import type { CreateProductRunRequest, ExecuteProductRunRequest, ProductArtifactView, ProductRunState } from '@jarvis/shared';
import type { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import type { ProductFactoryPublisher } from './product-factory-events.hub.js';
import { publishTerminal } from './product-factory.emit.js';
import { ProductFactoryConflictError, ProductFactoryValidationError } from './product-factory.errors.js';
import { assertSafeProductId } from './product-factory.ids.js';
import { runProductPipeline } from './product-factory.loop.js';
import type { ProductFactoryDeps } from './product-factory.stage.js';
import { validateCreateProductRun, validateExecuteProductRun } from './product-factory.validate.js';

export interface ProductRunControl {
  readonly disk: ProductFactoryDiskStore;
  readonly hub: ProductFactoryPublisher;
  readonly active: Set<string>;
  deps(signal: AbortSignal | undefined, evaluatedAt?: string): ProductFactoryDeps;
  unstick(projectId: string, error: unknown): Promise<void>;
}

export async function createProductRun(control: ProductRunControl, request: CreateProductRunRequest): Promise<ProductRunState> {
  const valid = validateCreateProductRun(request);
  const createdAt = valid.createdAt ?? new Date().toISOString();
  await control.disk.claimProject(valid.projectId);
  const state: ProductRunState = {
    projectId: valid.projectId,
    productName: valid.productName,
    ideaBrief: valid.ideaBrief,
    status: 'created',
    currentStage: '01_product',
    qaCycle: 1,
    stageModels: valid.stageModels,
    artifacts: [],
    qaCycles: [],
    createdAt,
    updatedAt: createdAt,
  };
  await control.disk.writeState(state);
  control.hub.publish({ kind: 'run-created', projectId: state.projectId, timestamp: createdAt });
  return state;
}

export async function executeProductRun(
  control: ProductRunControl,
  projectId: string,
  request: ExecuteProductRunRequest,
  signal?: AbortSignal,
): Promise<ProductRunState> {
  const id = assertSafeProductId(projectId, 'projectId');
  const body = validateExecuteProductRun(request);
  if (control.active.has(id)) throw new ProductFactoryConflictError(`Product run already exists: ${id}.`);
  control.active.add(id);
  try {
    const state = await control.disk.readState(id);
    if (state.status !== 'created') throw new ProductFactoryConflictError(`Product run is ${state.status}.`);
    if (signal?.aborted) return stopAborted(control, state);
    const clock = body.evaluatedAt ?? state.updatedAt;
    const running: ProductRunState = { ...state, status: 'running', updatedAt: clock };
    await control.disk.writeState(running);
    const final = await runProductPipeline(control.deps(signal, clock), running);
    publishTerminal(control.hub, final);
    return final;
  } catch (error: unknown) {
    await control.unstick(id, error);
    control.hub.publish({
      kind: 'error',
      projectId: id,
      timestamp: new Date().toISOString(),
      message: safeMessage(error),
    });
    const saved = await control.disk.readState(id).catch(() => undefined);
    if (saved?.status === 'aborted') publishTerminal(control.hub, saved);
    throw error;
  } finally {
    control.active.delete(id);
  }
}

export async function readRecordedArtifact(
  disk: ProductFactoryDiskStore,
  projectId: string,
  artifactPath: string,
): Promise<ProductArtifactView> {
  const id = assertSafeProductId(projectId, 'projectId');
  if (typeof artifactPath !== 'string' || artifactPath.trim() === '') {
    throw new ProductFactoryValidationError('Product artifact path is required.');
  }
  const state = await disk.readState(id);
  if (!recordedPaths(state).has(artifactPath)) {
    throw new ProductFactoryValidationError('Product artifact path is not recorded.');
  }
  return { projectId: id, artifactPath, content: await disk.readText(artifactPath) };
}

async function stopAborted(control: ProductRunControl, state: ProductRunState): Promise<ProductRunState> {
  const aborted: ProductRunState = { ...state, status: 'aborted', stopReason: 'Product run aborted.', updatedAt: state.updatedAt };
  await control.disk.writeState(aborted);
  publishTerminal(control.hub, aborted);
  return aborted;
}

function recordedPaths(state: ProductRunState): Set<string> {
  const paths = new Set<string>();
  for (const artifact of state.artifacts) paths.add(artifact.artifactPath);
  for (const cycle of state.qaCycles) {
    paths.add(cycle.buildArtifactPath);
    paths.add(cycle.runtimeBriefPath);
    paths.add(cycle.qaReportPath);
    if (cycle.ticketsPath !== undefined) paths.add(cycle.ticketsPath);
  }
  if (state.releaseSignoffPath !== undefined) paths.add(state.releaseSignoffPath);
  return paths;
}

function safeMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : '';
  if (raw === '' || raw.includes('/') || raw.includes('\\') || /^[A-Za-z]:/.test(raw)) return 'Product run failed.';
  return raw;
}
