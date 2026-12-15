import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MeetingStreamEvent } from '@jarvis/shared';
import { emptyStream, reduceStream } from './stream-state.js';
import { openMeetingStream } from './use-meeting-stream.js';

const stamp = '2026-12-15T00:00:00.000Z';

class FakeEventSource {
  static latest: FakeEventSource | undefined;
  onmessage: ((message: { data: string; lastEventId: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(readonly url: string) {
    FakeEventSource.latest = this;
  }

  close(): void {
    this.closed = true;
  }

  emit(id: string, event: MeetingStreamEvent): void {
    this.onmessage?.({ data: JSON.stringify(event), lastEventId: id });
  }

  fail(): void {
    this.onerror?.();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeEventSource.latest = undefined;
});

describe('openMeetingStream', () => {
  it('closes on finalized, ignores a later session, and skips repeated delta ids', () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    const box = { state: emptyStream() };
    const stop = openMeetingStream('meet/1', {
      onEvent: (id, event) => {
        box.state = reduceStream(box.state, { id, event });
      },
      onNotice: () => undefined,
    });
    const source = sourceOrThrow();
    expect(source.url).toContain('/meetings/meet%2F1/events');
    const delta: MeetingStreamEvent = { kind: 'seat-delta', sessionId: 'meet1', timestamp: stamp, turn: 1, seatId: 'seat-a', delta: 'Pos' };
    source.emit('1', delta);
    source.emit('1', { ...delta, delta: 'AGAIN' });
    expect(box.state.seatText['seat-a']).toBe('Pos');
    source.emit('2', { kind: 'finalized', sessionId: 'meet1', timestamp: stamp });
    expect(source.closed).toBe(true);
    source.emit('3', { ...delta, delta: 'late' });
    expect(box.state.seatText['seat-a']).toBe('Pos');
    stop();
  });

  it('closes on error and ignores events after the session switches', () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    const notices: string[] = [];
    let state = emptyStream();
    const stop = openMeetingStream('meet1', {
      onEvent: (id, event) => {
        state = reduceStream(state, { id, event });
      },
      onNotice: (notice) => notices.push(notice),
    });
    const source = sourceOrThrow();
    source.fail();
    expect(source.closed).toBe(true);
    expect(notices).toEqual(['Live connection closed.']);
    stop();
    source.emit('9', { kind: 'seat-delta', sessionId: 'meet1', timestamp: stamp, turn: 1, seatId: 'seat-a', delta: 'Nope' });
    expect(state.seatText['seat-a']).toBeUndefined();
  });
});

function sourceOrThrow(): FakeEventSource {
  const source = FakeEventSource.latest;
  if (source === undefined) throw new Error('EventSource was not opened.');
  return source;
}
