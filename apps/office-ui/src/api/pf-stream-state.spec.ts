import { describe, expect, it } from 'vitest';
import type { ProductFactoryStreamEvent } from '@jarvis/shared';
import { parseProductStreamEvent } from './pf-stream-event.js';
import { emptyProductStream, reduceProductStream } from './pf-stream-state.js';

const base = { projectId: 'queue', timestamp: '2026-12-15T00:00:00.000Z' };

describe('reduceProductStream', () => {
  it('keeps one copy of a repeated delta id and resets when the project stream starts over', () => {
    const delta: ProductFactoryStreamEvent = { ...base, kind: 'stage-delta', stage: '01_product', cycle: 1, delta: 'Brief' };
    let state = reduceProductStream(emptyProductStream(), { id: '1', event: delta });
    state = reduceProductStream(state, { id: '1', event: { ...delta, delta: 'AGAIN' } });
    expect(state.liveText).toBe('Brief');
    const reset = reduceProductStream(emptyProductStream(), { id: '1', event: { ...delta, delta: 'Next' } });
    expect(reset.liveText).toBe('Next');
    expect(reset.appliedIds['1']).toBe(true);
  });

  it('records stage boundaries, a QA cycle, and an error', () => {
    let state = reduceProductStream(emptyProductStream(), frame({ ...base, kind: 'stage-started', stage: '03_design', cycle: 1 }));
    expect(state.stage).toBe('03_design');
    expect(state.liveText).toBe('');
    state = reduceProductStream(state, frame({ ...base, kind: 'stage-completed', stage: '03_design', cycle: 1 }));
    state = reduceProductStream(state, frame({ ...base, kind: 'qa-cycle-completed', cycle: 2, verdict: 'FAIL' }));
    expect(state.cycle).toBe(2);
    expect(state.statusNote).toBe('qa-cycle-completed');
    state = reduceProductStream(state, frame({ ...base, kind: 'error', message: 'stopped' }));
    expect(state.error).toBe('stopped');
    expect(parseProductStreamEvent(JSON.stringify({ ...base, kind: 'stage-started', stage: '01_product', cycle: 1 }))?.kind).toBe('stage-started');
    expect(parseProductStreamEvent('not-json')).toBeUndefined();
    expect(parseProductStreamEvent(JSON.stringify({ kind: 'stage-delta', projectId: 'queue' }))).toBeUndefined();
  });
});

function frame(event: ProductFactoryStreamEvent): { id: string; event: ProductFactoryStreamEvent } {
  return { id: event.kind, event };
}
