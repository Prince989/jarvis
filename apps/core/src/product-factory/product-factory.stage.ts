import type { AgyExecutor, ProductFactoryStage, ProductRunState, ProductStageArtifact } from '@jarvis/shared';
import type { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import type { QuotaSnapshotProvider } from '../quota/quota.tokens.js';
import type { QuotaGovernorService } from '../quota/quota-governor.service.js';
import type { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import type { ProductFactoryPublisher } from './product-factory-events.hub.js';
import { emitStageDelta, emitStageStarted } from './product-factory.emit.js';
import { readProductText } from './product-factory.execute.js';
import { ProductFactoryProtocolError } from './product-factory.errors.js';

export interface ProductFactoryDeps {
  readonly disk: ProductFactoryDiskStore;
  readonly quota: QuotaGovernorService;
  readonly alerts: AlertDispatcherService;
  readonly executor: AgyExecutor;
  readonly snapshots: QuotaSnapshotProvider;
  readonly signal?: AbortSignal;
  readonly events?: ProductFactoryPublisher;
  readonly evaluatedAt?: string;
}

export async function runModelStage(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  stage: ProductFactoryStage,
  cycle: number,
  prompt: string,
): Promise<
  | { readonly kind: 'text'; readonly text: string; readonly state: ProductRunState }
  | { readonly kind: 'stopped'; readonly state: ProductRunState }
> {
  const staged: ProductRunState = { ...state, currentStage: stage, qaCycle: cycle, status: 'running' };
  await deps.disk.writeState(staged);
  const gated = await gateQuota(deps, staged, stage);
  if (gated !== 'continue') return { kind: 'stopped', state: gated };
  emitStageStarted(deps, staged, stage, cycle);
  try {
    const text = await readProductText(
      deps.executor,
      {
        departmentId: 'product-factory',
        model: staged.stageModels[stage],
        taskRef: `pf:${staged.projectId}:${stage}:c${cycle}`,
        prompt,
        signal: deps.signal,
      },
      (delta) => emitStageDelta(deps, staged, stage, cycle, delta),
    );
    if (deps.signal?.aborted) {
      return { kind: 'stopped', state: await saveStopped(deps, staged, 'aborted', 'Product run aborted.') };
    }
    return { kind: 'text', text, state: staged };
  } catch (error: unknown) {
    if (error instanceof ProductFactoryProtocolError || deps.signal?.aborted) {
      return { kind: 'stopped', state: await saveStopped(deps, staged, 'aborted', 'Product run aborted.') };
    }
    throw error;
  }
}

async function gateQuota(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  stage: ProductFactoryStage,
): Promise<ProductRunState | 'continue'> {
  if (deps.signal?.aborted) return saveStopped(deps, state, 'aborted', 'Product run aborted.');
  const loaded = await Promise.resolve(deps.snapshots());
  if (deps.signal?.aborted) return saveStopped(deps, state, 'aborted', 'Product run aborted.');
  const clock = deps.evaluatedAt ?? state.createdAt;
  const decision = deps.quota.evaluate({
    departmentId: 'product-factory',
    requestedModel: state.stageModels[stage],
    snapshots: loaded.filter((snapshot) => snapshot.departmentId === 'product-factory'),
    evaluatedAt: clock,
  });
  if (decision.action === 'allow' || decision.action === 'throttle') return 'continue';
  if (decision.action === 'trigger-fallback') {
    await deps.alerts.notifyQuotaExhausted({
      departmentId: 'product-factory',
      cause: `Product Factory quota exhausted. ${decision.reason}`,
      occurredAt: clock,
    });
  }
  return saveStopped(deps, state, 'paused-quota', decision.reason);
}

export async function rememberArtifact(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  artifact: ProductStageArtifact,
): Promise<ProductRunState> {
  const next: ProductRunState = {
    ...state,
    status: 'running',
    artifacts: [...state.artifacts, artifact],
    updatedAt: deps.evaluatedAt ?? state.createdAt,
  };
  await deps.disk.writeState(next);
  return next;
}

export async function saveStopped(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  status: 'aborted' | 'paused-quota',
  stopReason: string,
): Promise<ProductRunState> {
  const next: ProductRunState = { ...state, status, stopReason, updatedAt: deps.evaluatedAt ?? state.createdAt };
  await deps.disk.writeState(next);
  return next;
}
