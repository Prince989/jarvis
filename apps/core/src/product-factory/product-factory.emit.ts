import type { ProductFactoryStage, ProductRunState } from '@jarvis/shared';
import type { ProductFactoryPublisher } from './product-factory-events.hub.js';
import type { ProductFactoryDeps } from './product-factory.stage.js';

export function emitStageStarted(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  stage: ProductFactoryStage,
  cycle: number,
): void {
  deps.events?.publish({
    kind: 'stage-started',
    projectId: state.projectId,
    timestamp: new Date().toISOString(),
    stage,
    cycle,
  });
}

export function emitStageDelta(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  stage: ProductFactoryStage,
  cycle: number,
  delta: string,
): void {
  deps.events?.publish({
    kind: 'stage-delta',
    projectId: state.projectId,
    timestamp: new Date().toISOString(),
    stage,
    cycle,
    delta,
  });
}

export function emitStageCompleted(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  stage: ProductFactoryStage,
  cycle: number,
): void {
  deps.events?.publish({
    kind: 'stage-completed',
    projectId: state.projectId,
    timestamp: new Date().toISOString(),
    stage,
    cycle,
  });
}

export function emitQaCycle(deps: ProductFactoryDeps, state: ProductRunState, cycle: number, verdict: 'PASS' | 'FAIL'): void {
  deps.events?.publish({
    kind: 'qa-cycle-completed',
    projectId: state.projectId,
    timestamp: new Date().toISOString(),
    cycle,
    verdict,
  });
}

export function publishTerminal(hub: ProductFactoryPublisher, state: ProductRunState): void {
  const projectId = state.projectId;
  const timestamp = new Date().toISOString();
  if (state.status === 'released') hub.publish({ kind: 'released', projectId, timestamp });
  else if (state.status === 'escalated-blocked') hub.publish({ kind: 'escalated-blocked', projectId, timestamp });
  else if (state.status === 'paused-quota') hub.publish({ kind: 'quota-paused', projectId, timestamp });
  else if (state.status === 'aborted') hub.publish({ kind: 'aborted', projectId, timestamp });
}
