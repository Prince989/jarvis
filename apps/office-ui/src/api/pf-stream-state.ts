import type { ProductFactoryStreamEvent } from '@jarvis/shared';

export interface ProductStreamState {
  readonly stage: string;
  readonly cycle: number;
  readonly liveText: string;
  readonly appliedIds: Readonly<Record<string, true>>;
  readonly lastEventId: string;
  readonly statusNote: string;
  readonly error?: string;
}

export interface ProductStreamFrame {
  readonly id: string;
  readonly event: ProductFactoryStreamEvent;
}

export function emptyProductStream(): ProductStreamState {
  return { stage: '', cycle: 0, liveText: '', appliedIds: {}, lastEventId: '', statusNote: 'idle' };
}

export function reduceProductStream(state: ProductStreamState, frame: ProductStreamFrame): ProductStreamState {
  if (frame.id !== '' && state.appliedIds[frame.id] === true) return state;
  const appliedIds = frame.id === '' ? state.appliedIds : { ...state.appliedIds, [frame.id]: true as const };
  const lastEventId = frame.id === '' ? state.lastEventId : frame.id;
  const event = frame.event;
  const base = { ...state, appliedIds, lastEventId };
  if (event.kind === 'stage-started') {
    return { ...base, stage: event.stage, cycle: event.cycle, liveText: '', statusNote: 'stage-started' };
  }
  if (event.kind === 'stage-delta') {
    return { ...base, stage: event.stage, cycle: event.cycle, liveText: state.liveText + event.delta, statusNote: 'stage-delta' };
  }
  if (event.kind === 'stage-completed') {
    return { ...base, stage: event.stage, cycle: event.cycle, liveText: '', statusNote: 'stage-completed' };
  }
  if (event.kind === 'qa-cycle-completed') {
    return { ...base, cycle: event.cycle, liveText: '', statusNote: 'qa-cycle-completed' };
  }
  if (event.kind === 'error') return { ...base, error: event.message, statusNote: 'error' };
  return { ...base, statusNote: event.kind };
}

export function isProductBoundary(kind: ProductFactoryStreamEvent['kind']): boolean {
  return (
    kind === 'stage-completed' ||
    kind === 'qa-cycle-completed' ||
    kind === 'quota-paused' ||
    kind === 'escalated-blocked' ||
    kind === 'aborted' ||
    kind === 'released'
  );
}

export function isProductTerminalEvent(kind: ProductFactoryStreamEvent['kind']): boolean {
  return kind === 'released' || kind === 'escalated-blocked' || kind === 'aborted' || kind === 'quota-paused';
}
