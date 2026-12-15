import type { MeetingStreamEvent } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { MeetingEventsHub } from './meeting-events.hub.js';

describe('MeetingEventsHub', () => {
  it('completes the live subject when a session is finalized', () => {
    const hub = new MeetingEventsHub();
    const seen: string[] = [];
    let completed = false;
    hub.stream('live1').subscribe({
      next: (event) => seen.push(event.kind),
      complete: () => {
        completed = true;
      },
    });
    publish(hub, 'live1', 'session-created');
    publish(hub, 'live1', 'finalized');
    expect(seen).toEqual(['session-created', 'finalized']);
    expect(completed).toBe(true);
    const replay: string[] = [];
    hub.stream('live1').subscribe((event) => replay.push(event.kind));
    expect(replay).toEqual(['session-created', 'finalized']);
  });

  it('replays a finalized session once and does not open a new subject', () => {
    const hub = new MeetingEventsHub();
    publish(hub, 'done', 'session-created');
    publish(hub, 'done', 'finalized');
    const replay: string[] = [];
    const ids: string[] = [];
    let completed = false;
    hub.frames('done').subscribe({
      next: (frame) => {
        replay.push(frame.event.kind);
        ids.push(frame.id);
      },
      complete: () => {
        completed = true;
      },
    });
    expect(replay).toEqual(['session-created', 'finalized']);
    expect(ids).toEqual(['0', '1']);
    expect(completed).toBe(true);
    expect(hub.hasLiveSubject('done')).toBe(false);
    hub.publish({ kind: 'error', sessionId: 'done', timestamp: '2026-12-15T00:00:00.000Z', message: 'late' });
    expect(replay).toEqual(['session-created', 'finalized']);
    expect(hub.hasLiveSubject('done')).toBe(false);
  });

  it('drops the oldest finalized log after 100 sessions', () => {
    const hub = new MeetingEventsHub();
    for (let index = 0; index < 101; index += 1) {
      const sessionId = `s${index}`;
      publish(hub, sessionId, 'session-created');
      publish(hub, sessionId, 'finalized');
    }
    const dropped: string[] = [];
    hub.stream('s0').subscribe((event) => dropped.push(event.kind));
    const kept: string[] = [];
    hub.stream('s1').subscribe((event) => kept.push(event.kind));
    expect(dropped).toEqual([]);
    expect(kept).toEqual(['session-created', 'finalized']);
  });

  it('completes an evicted finalized session without a live subject', () => {
    const hub = new MeetingEventsHub();
    for (let index = 0; index < 101; index += 1) {
      const sessionId = `e${index}`;
      publish(hub, sessionId, 'session-created');
      publish(hub, sessionId, 'finalized');
    }
    let completed = false;
    hub.stream('e0', true).subscribe({ complete: () => { completed = true; } });
    expect(completed).toBe(true);
    expect(hub.hasLiveSubject('e0')).toBe(false);
  });

  it('completes a post-restart finalized session without a live subject', () => {
    const hub = new MeetingEventsHub();
    let completed = false;
    hub.frames('after-restart', true).subscribe({ complete: () => { completed = true; } });
    expect(completed).toBe(true);
    expect(hub.hasLiveSubject('after-restart')).toBe(false);
  });
});

function publish(hub: MeetingEventsHub, sessionId: string, kind: 'session-created' | 'finalized'): void {
  const event: MeetingStreamEvent =
    kind === 'finalized'
      ? { kind, sessionId, timestamp: '2026-12-15T00:00:00.000Z' }
      : { kind, sessionId, timestamp: '2026-12-15T00:00:00.000Z' };
  hub.publish(event);
}
