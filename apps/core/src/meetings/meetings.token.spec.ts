import { describe, expect, it } from 'vitest';
import { buildMeetingSeatPrompt } from './meeting.prompts.js';
import { EVALUATED_AT, chairText, meetingRequest, openMeeting, script, seat } from './meetings.spec-support.js';

const TURN1_RAW = 'TURN1_RAW_PROSE about the warehouse roof.';
const TURN1_FALSIFIER = 'turn-one-falsifier';
const TURN2_CHAIR = 'TURN2_CHAIR_SYNTHESIS';

describe('Meeting token compaction', () => {
  it('keeps turn 3 to the latest chair synthesis and earlier falsifiers', async () => {
    const direct = buildMeetingSeatPrompt({
      topic: 'Queue',
      role: 'Critic',
      directive: 'Attack assumptions.',
      turn: 3,
      speaker: 'founder',
      openingMessage: 'TURN3_OPENING',
      latestChairSynthesis: TURN2_CHAIR,
      earlierFalsifiers: [TURN1_FALSIFIER, TURN1_FALSIFIER],
    });
    expect(direct).toContain(TURN2_CHAIR);
    expect(direct).toContain(TURN1_FALSIFIER);
    expect(direct).toContain('250-300');
    expect(direct.includes(TURN1_RAW)).toBe(false);
    expect(direct.match(/turn-one-falsifier/g)).toHaveLength(1);

    const harness = await openMeeting();
    try {
      enqueue(harness, chairText({
        marker: TURN1_RAW,
        falsifiers: [TURN1_FALSIFIER],
        questions: ['What evidence?'],
      }));
      enqueue(harness, chairText({
        marker: TURN2_CHAIR,
        falsifiers: ['turn-two-falsifier'],
        questions: ['Still true?'],
      }));
      enqueue(harness, chairText({
        marker: 'TURN3_CHAIR',
        falsifiers: ['turn-three-falsifier'],
        questions: ['Done?'],
      }));
      const created = await harness.service.createSession(meetingRequest({
        seats: [seat('seat-a')],
      }));
      await harness.service.postTurn(created.sessionId, {
        speaker: 'founder',
        message: 'open',
        evaluatedAt: EVALUATED_AT,
      });
      await harness.service.postTurn(created.sessionId, {
        speaker: 'founder',
        message: 'push',
        evaluatedAt: EVALUATED_AT,
      });
      const third = await harness.service.postTurn(created.sessionId, {
        speaker: 'founder',
        message: 'TURN3_OPENING',
        evaluatedAt: EVALUATED_AT,
      });
      const seatPrompt = harness.prompts[4];
      expect(third.turns).toHaveLength(3);
      expect(seatPrompt).toContain(TURN2_CHAIR);
      expect(seatPrompt).toContain(TURN1_FALSIFIER);
      expect(seatPrompt).toContain('250-300');
      expect(seatPrompt?.includes(TURN1_RAW)).toBe(false);
    } finally {
      await harness.cleanup();
    }
  });
});

function enqueue(
  harness: Awaited<ReturnType<typeof openMeeting>>,
  synthesis: string,
): void {
  harness.stub.enqueue(script('seat-body'));
  harness.stub.enqueue(script(synthesis));
}
