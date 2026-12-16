import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProductFactoryStreamEvent } from '@jarvis/shared';
import { emptyProductStream, reduceProductStream } from './pf-stream-state.js';
import { openProductStream } from './use-product-factory-stream.js';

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

  emit(id: string, event: ProductFactoryStreamEvent): void {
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

describe('openProductStream', () => {
  it('closes on a terminal event and ignores a stale event after the project switches', () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    let generation = 1;
    let state = emptyProductStream();
    const stop = openProductStream('queue/1', {
      onEvent: (id, event) => {
        if (generation !== 1) return;
        state = reduceProductStream(state, { id, event });
      },
      onNotice: () => undefined,
    });
    const source = sourceOrThrow();
    expect(source.url).toContain('/product-factory/runs/queue%2F1/events');
    const delta: ProductFactoryStreamEvent = { kind: 'stage-delta', projectId: 'queue', timestamp: stamp, stage: '04_build', cycle: 1, delta: 'Code' };
    source.emit('4', delta);
    source.emit('4', { ...delta, delta: 'AGAIN' });
    expect(state.liveText).toBe('Code');
    generation = 2;
    stop();
    source.emit('5', { ...delta, delta: 'late' });
    expect(state.liveText).toBe('Code');
    expect(source.closed).toBe(true);
  });

  it('closes on every terminal event', () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    for (const kind of ['released', 'escalated-blocked', 'aborted', 'quota-paused'] as const) {
      openProductStream(kind, { onEvent: () => undefined, onNotice: () => undefined });
      const source = sourceOrThrow();
      source.emit('1', { kind, projectId: kind, timestamp: stamp });
      expect(source.closed).toBe(true);
    }
  });

  it('closes on error and on a released event', () => {
    vi.stubGlobal('EventSource', FakeEventSource);
    const notices: string[] = [];
    openProductStream('queue', {
      onEvent: () => undefined,
      onNotice: (notice) => notices.push(notice),
    });
    const source = sourceOrThrow();
    source.emit('1', { kind: 'released', projectId: 'queue', timestamp: stamp });
    expect(source.closed).toBe(true);
    source.fail();
    expect(notices).toEqual([]);
    const next = openProductStream('other', { onEvent: () => undefined, onNotice: (notice) => notices.push(notice) });
    sourceOrThrow().fail();
    expect(notices).toEqual(['Live connection closed.']);
    next();
  });
});

function sourceOrThrow(): FakeEventSource {
  const source = FakeEventSource.latest;
  if (source === undefined) throw new Error('missing source');
  return source;
}
