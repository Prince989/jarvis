import type { QuotaSnapshot } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { MeetingValidationError } from './meeting.errors.js';
import {
  EVALUATED_AT,
  chairText,
  meetingRequest,
  openMeeting,
  script,
  seat,
  snapshots,
} from './meetings.spec-support.js';

describe('Autonomous meeting guards', () => {
  it('pauses a cross-team shiadata meeting at 100% with no fallback', async () => {
    const harness = await openMeeting(undefined, undefined, () => exhausted());
    try {
      const created = await harness.service.createSession(crossTeam());
      const paused = await harness.service.runAutonomous(created.sessionId, {
        agenda: 'Quota is gone.',
        maxRounds: 2,
        evaluatedAt: EVALUATED_AT,
      });
      expect(paused.status).toBe('paused-quota');
      expect(harness.prompts).toHaveLength(0);
      expect(harness.fallback.notices).toHaveLength(0);
      for (const adapter of harness.adapters) {
        expect(adapter.sent).toHaveLength(0);
      }
    } finally {
      await harness.cleanup();
    }
  });

  it('caps an autonomous run when quota returns throttle', async () => {
    const harness = await openMeeting(undefined, undefined, () => snapshots('product-factory', 80));
    try {
      harness.stub.enqueue(script('seat-body'));
      harness.stub.enqueue(script(chairText({
        consensus: 'NO',
        falsifiers: ['Still open after the warning.'],
        briefings: ['Stay on one round.'],
      })));
      const created = await harness.service.createSession(teamInternal());
      const done = await harness.service.runAutonomous(created.sessionId, {
        agenda: 'Keep the sync short.',
        maxRounds: 3,
        evaluatedAt: EVALUATED_AT,
      });
      expect(done.status).toBe('finalized');
      expect(done.turns).toHaveLength(1);
      expect(done.turns[0]?.consensusReached).toBe(false);
      expect(harness.prompts).toHaveLength(2);
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects an autonomous founder meeting and a downgraded shiadata chair', async () => {
    const harness = await openMeeting();
    try {
      const created = await harness.service.createSession(meetingRequest());
      await expect(
        harness.service.runAutonomous(created.sessionId, { agenda: 'no', evaluatedAt: EVALUATED_AT }),
      ).rejects.toBeInstanceOf(MeetingValidationError);
      await expect(harness.service.createSession(crossTeam({
        chair: { role: 'Jarvis chair', departmentId: 'jarvis', model: 'argon' },
      }))).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
    } finally {
      await harness.cleanup();
    }
  });
});

function exhausted(): readonly QuotaSnapshot[] {
  return (['jarvis', 'shiadata', 'product-factory'] as const).flatMap((departmentId) =>
    snapshots(departmentId, 100),
  );
}

function crossTeam(overrides: Partial<ReturnType<typeof meetingRequest>> = {}): ReturnType<typeof meetingRequest> {
  return meetingRequest({
    sessionId: 'cross1',
    mode: 'jarvis-cross-team',
    convener: { kind: 'jarvis', label: 'Jarvis', departmentId: 'jarvis' },
    trigger: 'issue-detected',
    triggerReason: 'Queue ownership drifted.',
    chair: { role: 'Jarvis chair', departmentId: 'jarvis', model: 'hydrogen-high' },
    seats: [seat('factory', 'product-factory', 'argon'), seat('evidence', 'shiadata', 'hydrogen-high')],
    ...overrides,
  });
}

function teamInternal(): ReturnType<typeof meetingRequest> {
  return meetingRequest({
    sessionId: 'team1',
    mode: 'team-internal',
    departmentId: 'product-factory',
    convener: { kind: 'team-lead', label: 'Product lead', departmentId: 'product-factory' },
    trigger: 'team-sync',
    triggerReason: 'Stage review.',
    chair: { role: 'Product chair', departmentId: 'product-factory', model: 'argon' },
    seats: [seat('seat-a', 'product-factory', 'flash')],
  });
}
