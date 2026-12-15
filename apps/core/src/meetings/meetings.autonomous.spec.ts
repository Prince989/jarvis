import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CreateMeetingRequest } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { MeetingValidationError } from './meeting.errors.js';
import { EVALUATED_AT, chairText, meetingRequest, openMeeting, script, seat } from './meetings.spec-support.js';

describe('Autonomous meetings', () => {
  it('stops a cross-team meeting on consensus and fans out blocking alerts', async () => {
    const harness = await openMeeting();
    try {
      harness.stub.enqueue(script('factory-seat'));
      harness.stub.enqueue(script('shiadata-seat'));
      harness.stub.enqueue(script(chairText({
        consensus: 'YES',
        falsifiers: ['A live counterexample exists.'],
        briefings: ['Product factory owns the queue change.', 'Shiadata keeps Hydrogen High.'],
        escalations: ['Staging is blocked until the founder picks a date.'],
        marker: 'CROSS_CHAIR',
      })));
      const created = await harness.service.createSession(crossTeam());
      expect(created.chair.model).toBe('hydrogen-high');
      expect(created.seats.find((item) => item.departmentId === 'shiadata')?.model).toBe('hydrogen-high');
      const done = await harness.service.runAutonomous(created.sessionId, {
        agenda: 'Queue ownership is split.',
        maxRounds: 3,
        evaluatedAt: EVALUATED_AT,
      });
      expect(done.status).toBe('finalized');
      expect(done.turns).toHaveLength(1);
      expect(done.turns[0]?.consensusReached).toBe(true);
      expect(done.turns[0]?.teamBriefings).toHaveLength(2);
      expect(harness.prompts).toHaveLength(3);
      expect(harness.prompts[1]?.includes('factory-seat')).toBe(false);
      expect(harness.taskRefs[2]).toBe('meeting:cross1:t1:chair');
      expect(harness.prompts[2]).toContain('factory-seat');
      expect(harness.prompts[2]).toContain('read from disk');
      expect(harness.fallback.notices).toHaveLength(0);
      for (const adapter of harness.adapters) {
        expect(adapter.sent).toHaveLength(1);
        expect(adapter.sent[0]?.severity).toBe('blocking');
      }
      const implement = await readFile(join(harness.dir, 'cross1', 'IMPLEMENT.md'), 'utf8');
      expect(implement).toContain('jarvis-cross-team');
      expect(implement).toContain('issue-detected');
      expect(implement).toContain('## Team Briefings');
      expect(implement).toContain('Product factory owns the queue change.');
    } finally {
      await harness.cleanup();
    }
  });

  it('runs a team-internal meeting and rejects a foreign seat', async () => {
    const harness = await openMeeting();
    try {
      await expect(harness.service.createSession(teamInternal({
        chair: { role: 'Product chair', departmentId: 'product-factory', model: 'hydrogen-high' },
        seats: [seat('seat-a', 'product-factory', 'argon'), seat('seat-b', 'jarvis', 'flash')],
      }))).rejects.toBeInstanceOf(MeetingValidationError);
      harness.stub.enqueue(script('local-a'));
      harness.stub.enqueue(script(chairText({
        consensus: 'NO',
        falsifiers: ['The stage gate is untested.'],
        briefings: ['Engineering stays on the PRD.'],
      })));
      const created = await harness.service.createSession(teamInternal({
        sessionId: 'team1',
        seats: [seat('seat-a', 'product-factory')],
      }));
      const done = await harness.service.runAutonomous(created.sessionId, {
        agenda: 'Align the next stage.',
        maxRounds: 1,
        evaluatedAt: EVALUATED_AT,
      });
      expect(done.status).toBe('finalized');
      expect(done.implementPath).toBe('team1/IMPLEMENT.md');
      expect(done.turns).toHaveLength(1);
    } finally {
      await harness.cleanup();
    }
  });

  it('lets the Founder drop into an open cross-team session', async () => {
    const harness = await openMeeting();
    try {
      harness.stub.enqueue(script('factory-seat'));
      harness.stub.enqueue(script('shiadata-seat'));
      harness.stub.enqueue(script(chairText({
        consensus: 'NO',
        falsifiers: ['Still open.'],
        briefings: ['Wait for the founder note.'],
        questions: ['Which date?'],
      })));
      const created = await harness.service.createSession(crossTeam({ sessionId: 'drop1' }));
      const turned = await harness.service.postTurn(created.sessionId, {
        speaker: 'founder',
        message: 'FOUNDER_DROPIN',
        evaluatedAt: EVALUATED_AT,
      });
      expect(turned.mode).toBe('jarvis-cross-team');
      expect(turned.status).toBe('awaiting-founder');
      expect(harness.prompts[0]).toContain('FOUNDER_DROPIN');
      expect(harness.prompts[1]?.includes('factory-seat')).toBe(false);
    } finally {
      await harness.cleanup();
    }
  });
});

function crossTeam(overrides: Partial<CreateMeetingRequest> = {}): CreateMeetingRequest {
  return meetingRequest({
    sessionId: 'cross1',
    mode: 'jarvis-cross-team',
    departmentId: 'jarvis',
    convener: { kind: 'jarvis', label: 'Jarvis', departmentId: 'jarvis' },
    trigger: 'issue-detected',
    triggerReason: 'Queue ownership drifted.',
    chair: { role: 'Jarvis chair', departmentId: 'jarvis', model: 'hydrogen-high' },
    seats: [seat('factory', 'product-factory', 'argon'), seat('evidence', 'shiadata', 'hydrogen-high')],
    ...overrides,
  });
}

function teamInternal(overrides: Partial<CreateMeetingRequest> = {}): CreateMeetingRequest {
  return meetingRequest({
    sessionId: 'team1',
    mode: 'team-internal',
    departmentId: 'product-factory',
    convener: { kind: 'team-lead', label: 'Product lead', departmentId: 'product-factory' },
    trigger: 'team-sync',
    triggerReason: 'Stage review.',
    chair: { role: 'Product chair', departmentId: 'product-factory', model: 'argon' },
    seats: [seat('seat-a', 'product-factory', 'flash')],
    ...overrides,
  });
}
