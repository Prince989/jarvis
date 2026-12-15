import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MeetingStreamEvent } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { MeetingDiskStore, type DiskSeatReply } from './meeting-disk.store.js';
import {
  EVALUATED_AT,
  chairText,
  meetingRequest,
  openMeeting,
  script,
  type MeetingHarness,
} from './meetings.spec-support.js';

const ALPHA = 'ALPHA_ONLY_OUTPUT';
const BETA = 'BETA_ONLY_OUTPUT';
const FOUNDER = 'FOUNDER_TURN_1';
const PUSHBACK = 'FOUNDER_PUSHBACK';

describe('MeetingsService', () => {
  it('runs a blind multi-turn meeting and replays SSE events', async () => {
    const harness = await openMeeting(
      (dir) =>
        new (class extends MeetingDiskStore {
          override async readTurnSeatReplies(
            sessionId: string,
            turn: number,
            expectedSeatIds: readonly string[],
          ): Promise<readonly DiskSeatReply[]> {
            const replies = await super.readTurnSeatReplies(sessionId, turn, expectedSeatIds);
            return replies.map((reply) => ({ ...reply, body: `${reply.body}\nDISK_SEAT_MARKER` }));
          }

          override async readChairSynthesis(sessionId: string, turn: number): Promise<string> {
            return `${await super.readChairSynthesis(sessionId, turn)}\nDISK_PRIOR_MARKER`;
          }
        })(dir),
    );
    const seen: MeetingStreamEvent[] = [];
    try {
      enqueueTurn(harness, [ALPHA, BETA], chairText({
        falsifiers: ['A counterexample lands.'],
        questions: ['What would change your mind?'],
        marker: 'TURN1_JARVIS',
      }));
      enqueueTurn(harness, ['round-two-a', 'round-two-b'], chairText({
        falsifiers: ['still falsifiable'],
        questions: ['Ship or wait?'],
      }));
      const created = await harness.service.createSession(meetingRequest());
      const live = harness.hub.stream(created.sessionId).subscribe((event) => seen.push(event));
      const first = await harness.service.postTurn(created.sessionId, {
        speaker: 'founder',
        message: FOUNDER,
        evaluatedAt: EVALUATED_AT,
      });
      expect(first.status).toBe('awaiting-founder');
      expect(harness.prompts[1]?.includes(ALPHA)).toBe(false);
      expect(harness.prompts[0]).toContain(FOUNDER);
      expect(harness.prompts[0]).toContain('Do not flatter');
      expect(harness.prompts[0]).toContain('250-300');
      expect(harness.prompts[1]).toContain('Do not flatter');
      expect(harness.prompts[2]).toContain('DISK_SEAT_MARKER');
      expect(harness.prompts[2]).toContain(ALPHA);
      expect(harness.prompts[2]).toContain(BETA);
      expect(harness.prompts[2]).toContain('400-450');
      expect(harness.taskRefs[0]).toBe('meeting:meet1:t1:seat-a');
      expect(harness.taskRefs[2]).toBe('meeting:meet1:t1:chair');
      expect(harness.prompts[0]).not.toBe(harness.taskRefs[0]);
      expect(first.turns[0]?.falsifiers).toEqual(['A counterexample lands.']);
      expect(first.turns[0]?.questionsForFounder).toEqual(['What would change your mind?']);
      const second = await harness.service.postTurn(created.sessionId, {
        speaker: 'founder',
        message: PUSHBACK,
        evaluatedAt: EVALUATED_AT,
      });
      expect(second.turns).toHaveLength(2);
      expect(harness.prompts[3]).toContain('TURN1_JARVIS');
      expect(harness.prompts[3]).toContain('DISK_PRIOR_MARKER');
      expect(harness.prompts[3]).toContain(PUSHBACK);
      expect(harness.prompts[3]?.includes(ALPHA)).toBe(false);
      const finalized = await harness.service.finalizeSession(created.sessionId);
      expect(finalized.status).toBe('finalized');
      expect(finalized.implementPath).toBe('meet1/IMPLEMENT.md');
      const implement = await readFile(join(harness.dir, 'meet1', 'IMPLEMENT.md'), 'utf8');
      expect(implement).toContain('still falsifiable');
      expect(implement).toContain('founder-interactive');
      expect(implement).toContain('meet1/turn-1/opening.md');
      expect(implement).toContain('meet1/turn-1/seat-seat-a.md');
      expect(seen.map((event) => event.kind)).toEqual([
        'session-created',
        ...turnKinds(),
        ...turnKinds(),
        'finalized',
      ]);
      const replay: string[] = [];
      harness.hub.stream(created.sessionId).subscribe((event) => replay.push(event.kind));
      expect(replay).toEqual(seen.map((event) => event.kind));
      live.unsubscribe();
    } finally {
      await harness.cleanup();
    }
  });
});

function enqueueTurn(harness: MeetingHarness, seats: readonly string[], synthesis: string): void {
  for (const body of seats) harness.stub.enqueue(script(body));
  harness.stub.enqueue(script(synthesis));
}

function turnKinds(): readonly MeetingStreamEvent['kind'][] {
  return [
    'turn-started',
    'seat-started',
    'seat-delta',
    'seat-completed',
    'seat-started',
    'seat-delta',
    'seat-completed',
    'chair-started',
    'chair-delta',
    'chair-completed',
    'round-completed',
    'awaiting-founder',
  ];
}
