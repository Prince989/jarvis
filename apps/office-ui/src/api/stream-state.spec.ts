import { describe, expect, it } from 'vitest';
import { emptyStream, reduceStream, type StreamFrame } from './stream-state.js';

const base = { sessionId: 'meet1', timestamp: '2026-12-15T00:00:00.000Z' };

describe('reduceStream', () => {
  it('accumulates seat and chair deltas, then records terminal events', () => {
    let state = reduceStream(emptyStream(), frame('1', { ...base, kind: 'turn-started', turn: 1 }));
    state = reduceStream(state, frame('2', { ...base, kind: 'seat-started', turn: 1, seatId: 'seat-a' }));
    state = reduceStream(state, frame('3', { ...base, kind: 'seat-delta', turn: 1, seatId: 'seat-a', delta: 'Pos' }));
    state = reduceStream(state, frame('4', { ...base, kind: 'seat-delta', turn: 1, seatId: 'seat-a', delta: 'ition' }));
    state = reduceStream(state, frame('5', { ...base, kind: 'chair-started', turn: 1 }));
    state = reduceStream(state, frame('6', { ...base, kind: 'chair-delta', turn: 1, delta: 'No' }));
    state = reduceStream(state, frame('7', { ...base, kind: 'awaiting-founder', turn: 1 }));
    state = reduceStream(state, frame('8', { ...base, kind: 'finalized' }));
    state = reduceStream(state, frame('9', { ...base, kind: 'error', message: 'late' }));
    expect(state.seatText['seat-a']).toBe('Position');
    expect(state.chairText).toBe('No');
    expect(state.statusNote).toBe('error');
    expect(state.error).toBe('late');
    expect(state.timeline).toContain('awaiting-founder');
    expect(state.timeline).toContain('finalized');
  });

  it('clears seat text on a new turn and ignores a repeated event id', () => {
    let state = reduceStream(emptyStream(), frame('1', { ...base, kind: 'seat-delta', turn: 1, seatId: 'seat-a', delta: 'Old' }));
    state = reduceStream(state, frame('2', { ...base, kind: 'chair-delta', turn: 1, delta: 'Chair' }));
    state = reduceStream(state, frame('3', { ...base, kind: 'turn-started', turn: 2 }));
    expect(state.seatText['seat-a']).toBeUndefined();
    expect(state.chairText).toBe('');
    state = reduceStream(state, frame('4', { ...base, kind: 'seat-delta', turn: 2, seatId: 'seat-a', delta: 'Next' }));
    state = reduceStream(state, frame('4', { ...base, kind: 'seat-delta', turn: 2, seatId: 'seat-a', delta: 'Next' }));
    expect(state.seatText['seat-a']).toBe('Next');
    expect(state.lastEventId).toBe('4');
  });
});

function frame(id: string, event: StreamFrame['event']): StreamFrame {
  return { id, event };
}
