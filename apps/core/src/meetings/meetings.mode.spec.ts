import { describe, expect, it } from 'vitest';
import { MeetingValidationError } from './meeting.errors.js';
import { meetingRequest, openMeeting, seat } from './meetings.spec-support.js';

describe('Meeting mode invariants', () => {
  it('rejects a trigger or convener that does not match the mode', async () => {
    const harness = await openMeeting();
    try {
      await expect(harness.service.createSession(meetingRequest({ trigger: 'team-sync' }))).rejects.toBeInstanceOf(
        MeetingValidationError,
      );
      await expect(
        harness.service.createSession(
          meetingRequest({
            sessionId: 'cross1',
            mode: 'jarvis-cross-team',
            convener: { kind: 'jarvis', label: 'Jarvis', departmentId: 'product-factory' },
            trigger: 'issue-detected',
            triggerReason: 'Drift.',
            chair: { role: 'Chair', departmentId: 'jarvis', model: 'argon' },
            seats: [seat('seat-a', 'jarvis'), seat('seat-b', 'product-factory')],
          }),
        ),
      ).rejects.toBeInstanceOf(MeetingValidationError);
      await expect(
        harness.service.createSession(
          meetingRequest({
            sessionId: 'team1',
            mode: 'team-internal',
            departmentId: 'product-factory',
            convener: { kind: 'team-lead', label: 'Lead', departmentId: 'jarvis' },
            trigger: 'founder-request',
            triggerReason: 'Internal.',
            chair: { role: 'Chair', departmentId: 'product-factory', model: 'argon' },
            seats: [seat('seat-a', 'product-factory')],
          }),
        ),
      ).rejects.toBeInstanceOf(MeetingValidationError);
    } finally {
      await harness.cleanup();
    }
  });
});
