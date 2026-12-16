import type { ProductFactoryStreamEvent } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { ProductFactoryEventsHub } from './product-factory-events.hub.js';

const stamp = '2026-12-15T00:00:00.000Z';

describe('ProductFactoryEventsHub', () => {
  it('assigns monotonic ids and completes a terminal run', () => {
    const hub = new ProductFactoryEventsHub();
    const ids: string[] = [];
    const kinds: string[] = [];
    let completed = false;
    hub.frames('live').subscribe({
      next: (frame) => {
        ids.push(frame.id);
        kinds.push(frame.event.kind);
      },
      complete: () => {
        completed = true;
      },
    });
    hub.publish(event('live', 'run-created'));
    hub.publish(event('live', 'stage-started'));
    hub.publish(event('live', 'released'));
    expect(ids).toEqual(['0', '1', '2']);
    expect(kinds).toEqual(['run-created', 'stage-started', 'released']);
    expect(completed).toBe(true);
    expect(hub.hasLiveSubject('live')).toBe(false);
    const replay: string[] = [];
    hub.frames('live').subscribe((frame) => replay.push(frame.id));
    expect(replay).toEqual(['0', '1', '2']);
    expect(hub.hasLiveSubject('live')).toBe(false);
  });

  it('completes an evicted or post-restart terminal hint without a live subject', () => {
    const hub = new ProductFactoryEventsHub();
    for (let index = 0; index < 101; index += 1) {
      const projectId = `p${index}`;
      hub.publish(event(projectId, 'run-created'));
      hub.publish(event(projectId, 'released'));
    }
    let dropped = false;
    hub.frames('p0', true).subscribe({ complete: () => { dropped = true; } });
    expect(dropped).toBe(true);
    expect(hub.hasLiveSubject('p0')).toBe(false);
    const fresh = new ProductFactoryEventsHub();
    let restarted = false;
    fresh.frames('gone', true).subscribe({ complete: () => { restarted = true; } });
    expect(restarted).toBe(true);
    expect(fresh.hasLiveSubject('gone')).toBe(false);
  });

  it('completes and then ignores every terminal kind', () => {
    for (const kind of ['released', 'escalated-blocked', 'aborted', 'quota-paused'] as const) {
      const hub = new ProductFactoryEventsHub();
      let completed = false;
      hub.frames(kind).subscribe({ complete: () => { completed = true; } });
      hub.publish({ kind: 'run-created', projectId: kind, timestamp: stamp });
      hub.publish({ kind, projectId: kind, timestamp: stamp });
      expect(completed).toBe(true);
      expect(hub.hasLiveSubject(kind)).toBe(false);
      hub.publish({ kind: 'run-created', projectId: kind, timestamp: stamp });
      expect(hub.hasLiveSubject(kind)).toBe(false);
    }
  });
});

function event(projectId: string, kind: 'run-created' | 'stage-started' | 'released'): ProductFactoryStreamEvent {
  if (kind === 'stage-started') return { kind, projectId, timestamp: stamp, stage: '01_product', cycle: 1 };
  return { kind, projectId, timestamp: stamp };
}
