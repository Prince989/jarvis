import type { MeetingStreamEvent } from '@jarvis/shared';

export interface StreamState {
  readonly turn: number;
  readonly activeLabel: string;
  readonly seatText: Readonly<Record<string, string>>;
  readonly chairText: string;
  readonly timeline: readonly string[];
  readonly appliedIds: Readonly<Record<string, true>>;
  readonly lastEventId: string;
  readonly error?: string;
  readonly notice?: string;
  readonly statusNote: string;
}

export interface StreamFrame {
  readonly id: string;
  readonly event: MeetingStreamEvent;
}

export function emptyStream(): StreamState {
  return {
    turn: 0,
    activeLabel: '',
    seatText: {},
    chairText: '',
    timeline: [],
    appliedIds: {},
    lastEventId: '',
    statusNote: 'idle',
  };
}

export function withStreamNotice(state: StreamState, notice: string): StreamState {
  return { ...state, notice };
}

export function reduceStream(state: StreamState, frame: StreamFrame): StreamState {
  if (frame.id !== '' && state.appliedIds[frame.id] === true) return state;
  const appliedIds = markApplied(state.appliedIds, frame.id);
  const lastEventId = frame.id === '' ? state.lastEventId : frame.id;
  const event = frame.event;
  const timeline = [...state.timeline, event.kind].slice(-16);
  const base = { ...state, appliedIds, lastEventId, timeline };
  if (event.kind === 'turn-started') {
    return { ...emptyStream(), turn: event.turn, timeline, appliedIds, lastEventId, statusNote: 'turn-started' };
  }
  if (event.kind === 'seat-started') {
    return { ...base, turn: event.turn, activeLabel: event.seatId, statusNote: 'seat' };
  }
  if (event.kind === 'seat-delta') {
    const previous = state.seatText[event.seatId] ?? '';
    return { ...base, seatText: { ...state.seatText, [event.seatId]: previous + event.delta }, statusNote: 'seat' };
  }
  if (event.kind === 'chair-started') {
    return { ...base, turn: event.turn, activeLabel: 'chair', chairText: '', statusNote: 'chair' };
  }
  if (event.kind === 'chair-delta') {
    return { ...base, chairText: state.chairText + event.delta, statusNote: 'chair' };
  }
  if (event.kind === 'awaiting-founder') {
    return { ...base, activeLabel: '', statusNote: 'awaiting-founder' };
  }
  if (event.kind === 'finalized') {
    return { ...base, activeLabel: '', statusNote: 'finalized' };
  }
  if (event.kind === 'error') {
    return { ...base, error: event.message, statusNote: 'error' };
  }
  return { ...base, statusNote: event.kind };
}

export function isStreamBoundary(kind: MeetingStreamEvent['kind']): boolean {
  return (
    kind === 'turn-started' ||
    kind === 'awaiting-founder' ||
    kind === 'round-completed' ||
    kind === 'quota-paused' ||
    kind === 'finalized'
  );
}

function markApplied(applied: Readonly<Record<string, true>>, id: string): Readonly<Record<string, true>> {
  if (id === '') return applied;
  return { ...applied, [id]: true };
}
