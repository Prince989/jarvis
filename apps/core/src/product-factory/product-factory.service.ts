import { Inject, Injectable } from '@nestjs/common';
import type {
  AgyExecutor,
  CreateProductRunRequest,
  ExecuteProductRunRequest,
  ProductArtifactView,
  ProductRunState,
  StartProductRunRequest,
} from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { AGY_EXECUTOR } from '../executor/executor.tokens.js';
import { QUOTA_SNAPSHOT_PROVIDER, type QuotaSnapshotProvider } from '../quota/quota.tokens.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import { ProductFactoryEventsHub } from './product-factory-events.hub.js';
import { createProductRun, executeProductRun, readRecordedArtifact } from './product-factory.control.js';
import { ProductFactoryConflictError, ProductFactoryNotFoundError } from './product-factory.errors.js';
import { runProductPipeline } from './product-factory.loop.js';
import type { ProductFactoryDeps } from './product-factory.stage.js';
import { validateStartProductRun } from './product-factory.validate.js';

@Injectable()
export class ProductFactoryService {
  private readonly active = new Set<string>();

  constructor(
    @Inject(AGY_EXECUTOR) private readonly executor: AgyExecutor,
    @Inject(QuotaGovernorService) private readonly quota: QuotaGovernorService,
    @Inject(AlertDispatcherService) private readonly alerts: AlertDispatcherService,
    @Inject(ProductFactoryDiskStore) private readonly disk: ProductFactoryDiskStore,
    @Inject(QUOTA_SNAPSHOT_PROVIDER) private readonly snapshots: QuotaSnapshotProvider,
    @Inject(ProductFactoryEventsHub) private readonly hub: ProductFactoryEventsHub,
  ) {}

  async createRun(request: CreateProductRunRequest): Promise<ProductRunState> {
    return createProductRun(this.control(), request);
  }

  async executeRun(projectId: string, request: ExecuteProductRunRequest = {}, signal?: AbortSignal): Promise<ProductRunState> {
    return executeProductRun(this.control(), projectId, request, signal);
  }

  async readRunArtifact(projectId: string, artifactPath: string): Promise<ProductArtifactView> {
    return readRecordedArtifact(this.disk, projectId, artifactPath);
  }

  async runPipeline(request: StartProductRunRequest): Promise<ProductRunState> {
    const valid = validateStartProductRun(request);
    if (this.active.has(valid.projectId)) {
      throw new ProductFactoryConflictError(`Product run already exists: ${valid.projectId}.`);
    }
    this.active.add(valid.projectId);
    let claimed = false;
    try {
      if (valid.signal?.aborted) {
        return { ...initialState(valid), status: 'aborted', stopReason: 'Product run aborted.' };
      }
      await this.disk.claimProject(valid.projectId);
      claimed = true;
      const initial = initialState(valid);
      await this.disk.writeState(initial);
      return await runProductPipeline(this.deps(valid.signal), initial);
    } catch (error: unknown) {
      if (claimed) await this.unstick(valid.projectId, error);
      throw error;
    } finally {
      this.active.delete(valid.projectId);
    }
  }

  async getRun(projectId: string): Promise<ProductRunState> {
    return this.disk.readState(projectId);
  }

  async listRuns(): Promise<readonly ProductRunState[]> {
    const ids = await this.disk.listProjectIds();
    const runs: ProductRunState[] = [];
    for (const projectId of ids) {
      try {
        runs.push(await this.disk.readState(projectId));
      } catch (error: unknown) {
        if (error instanceof ProductFactoryNotFoundError) continue;
        throw error;
      }
    }
    return runs;
  }

  private control(): {
    disk: ProductFactoryDiskStore;
    hub: ProductFactoryEventsHub;
    active: Set<string>;
    deps: (signal: AbortSignal | undefined, evaluatedAt?: string) => ProductFactoryDeps;
    unstick: (projectId: string, error: unknown) => Promise<void>;
  } {
    return {
      disk: this.disk,
      hub: this.hub,
      active: this.active,
      deps: (signal, evaluatedAt) => this.deps(signal, this.hub, evaluatedAt),
      unstick: (projectId, error) => this.unstick(projectId, error),
    };
  }

  private deps(
    signal: AbortSignal | undefined,
    events?: ProductFactoryEventsHub,
    evaluatedAt?: string,
  ): ProductFactoryDeps {
    return {
      disk: this.disk,
      quota: this.quota,
      alerts: this.alerts,
      executor: this.executor,
      snapshots: this.snapshots,
      ...(events === undefined ? {} : { events }),
      ...(signal === undefined ? {} : { signal }),
      ...(evaluatedAt === undefined ? {} : { evaluatedAt }),
    };
  }

  private async unstick(projectId: string, error: unknown): Promise<void> {
    try {
      const current = await this.disk.readState(projectId);
      if (current.status !== 'running') return;
      await this.disk.writeState({
        ...current,
        status: 'aborted',
        stopReason: safeReason(error),
        updatedAt: current.createdAt,
      });
    } catch (recoverError: unknown) {
      if (!(recoverError instanceof ProductFactoryNotFoundError)) throw recoverError;
    }
  }
}

function initialState(request: StartProductRunRequest): ProductRunState {
  return {
    projectId: request.projectId,
    productName: request.productName,
    ideaBrief: request.ideaBrief,
    status: 'running',
    currentStage: '01_product',
    qaCycle: 1,
    stageModels: request.stageModels,
    artifacts: [],
    qaCycles: [],
    createdAt: request.evaluatedAt,
    updatedAt: request.evaluatedAt,
  };
}

function safeReason(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : '';
  if (raw === '' || raw.includes('/') || raw.includes('\\') || /^[A-Za-z]:/.test(raw)) return 'Product run failed.';
  return raw;
}
