import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BlockingAlertPayload, CreateMeetingRequest, QuotaSnapshot } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { StubAgyExecutor } from '../executor/stub-agy.executor.js';
import { MeetingConflictError, MeetingProtocolError } from './meeting.errors.js';
import {
  EVALUATED_AT,
  chairText,
  meetingRequest,
  openMeeting,
  script,
  seat,
  snapshots,
} from './meetings.spec-support.js';

describe('Meeting recovery, abort, and quota lock', () => {
  it('restores status after a failed turn and accepts a retry', async () => {
    const harness = await openMeeting();
    try {
      harness.stub.enqueue([{ kind: 'error', message: 'seat exploded' }]);
      const created = await harness.service.createSession(meetingRequest({ seats: [seat('seat-a')] }));
      await expect(
        harness.service.postTurn(created.sessionId, { speaker: 'founder', message: 'go' }),
      ).rejects.toBeInstanceOf(MeetingProtocolError);
      expect((await harness.service.getSession(created.sessionId)).status).toBe('open');
      harness.stub.enqueue(script('seat-a'));
      harness.stub.enqueue(script(chairText({ falsifiers: ['kept'], questions: ['next'] })));
      const retried = await harness.service.postTurn(created.sessionId, { speaker: 'founder', message: 'again' });
      expect(retried.status).toBe('awaiting-founder');
      harness.stub.enqueue(script('seat-again'));
      harness.stub.enqueue(script('still no consensus'));
      await expect(
        harness.service.postTurn(created.sessionId, { speaker: 'founder', message: 'third' }),
      ).rejects.toBeInstanceOf(MeetingProtocolError);
      expect((await harness.service.getSession(created.sessionId)).status).toBe('awaiting-founder');
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects finalize while a turn is running', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const harness = await openMeeting(undefined, async function* () {
      yield { kind: 'data', data: 'held' };
      await gate;
      yield { kind: 'end', exitCode: 0 };
    });
    try {
      const session = await harness.service.createSession(meetingRequest({ seats: [seat('seat-a')] }));
      const pending = harness.service.postTurn(session.sessionId, { speaker: 'founder', message: 'go' });
      while (harness.prompts.length < 1) await delay(5);
      await expect(harness.service.finalizeSession(session.sessionId)).rejects.toBeInstanceOf(MeetingConflictError);
      release?.();
      await expect(pending).rejects.toBeInstanceOf(MeetingProtocolError);
    } finally {
      release?.();
      await harness.cleanup();
    }
  });

  it('does not notify fallback when snapshots abort at 100%', async () => {
    const controller = new AbortController();
    const harness = await openMeeting(undefined, undefined, async () => {
      controller.abort();
      return snapshots('jarvis', 100);
    });
    try {
      const session = await harness.service.createSession(meetingRequest({ seats: [seat('seat-a')] }));
      await expect(
        harness.service.postTurn(session.sessionId, { speaker: 'founder', message: 'go' }, controller.signal),
      ).rejects.toThrow(/aborted/);
      expect(harness.fallback.notices).toHaveLength(0);
      expect((await harness.service.getSession(session.sessionId)).status).toBe('open');
    } finally {
      await harness.cleanup();
    }
  });

  it('finalizes when the blocking alert dispatch throws', async () => {
    const harness = await openMeeting(undefined, undefined, undefined, (adapters, fallback) => {
      return new (class extends AlertDispatcherService {
        override async dispatchBlocking(_alert: BlockingAlertPayload): Promise<never> {
          throw new Error('alert bus down');
        }
      })(adapters, fallback);
    });
    try {
      enqueueCross(harness.stub);
      const created = await harness.service.createSession(crossTeam());
      const seen: string[] = [];
      harness.hub.stream(created.sessionId).subscribe((event) => seen.push(event.kind));
      const done = await harness.service.runAutonomous(created.sessionId, {
        agenda: 'Escalate the blocker.',
        maxRounds: 1,
        evaluatedAt: EVALUATED_AT,
      });
      expect(done.status).toBe('finalized');
      expect(seen).toContain('error');
      expect(seen).toContain('finalized');
      const implement = await readFile(join(harness.dir, 'cross1', 'IMPLEMENT.md'), 'utf8');
      expect(implement).toContain('Staging is blocked');
    } finally {
      await harness.cleanup();
    }
  });

  it('pauses a shiadata cross-team meeting at 100% with no fallback', async () => {
    await expectMidTurnPause(2);
    await expectMidTurnPause(4);
  });
});

async function expectMidTurnPause(hotCall: number): Promise<void> {
  let calls = 0;
  const harness = await openMeeting(undefined, undefined, () => {
    calls += 1;
    return everyDepartment(calls >= hotCall ? 100 : 0);
  });
  try {
    harness.stub.enqueue(script('factory-a'));
    harness.stub.enqueue(script('factory-b'));
    harness.stub.enqueue(script('should-not-chair'));
    const created = await harness.service.createSession(crossTeam());
    const paused = await harness.service.runAutonomous(created.sessionId, {
      agenda: 'Quota lands mid-turn.',
      maxRounds: 1,
      evaluatedAt: EVALUATED_AT,
    });
    expect(paused.status).toBe('paused-quota');
    expect(harness.prompts).toHaveLength(hotCall - 1);
    expect(harness.fallback.notices).toHaveLength(0);
  } finally {
    await harness.cleanup();
  }
}

function everyDepartment(percent: number): readonly QuotaSnapshot[] {
  return (['jarvis', 'shiadata', 'product-factory'] as const).flatMap((departmentId) =>
    snapshots(departmentId, percent),
  );
}

function crossTeam(): CreateMeetingRequest {
  return meetingRequest({
    sessionId: 'cross1',
    mode: 'jarvis-cross-team',
    convener: { kind: 'jarvis', label: 'Jarvis', departmentId: 'jarvis' },
    trigger: 'issue-detected',
    triggerReason: 'Queue ownership drifted.',
    chair: { role: 'Jarvis chair', departmentId: 'jarvis', model: 'hydrogen-high' },
    seats: [
      seat('factory-a', 'product-factory', 'argon'),
      seat('factory-b', 'product-factory', 'flash'),
      seat('evidence', 'shiadata', 'hydrogen-high'),
    ],
  });
}

function enqueueCross(stub: StubAgyExecutor): void {
  stub.enqueue(script('factory-a'));
  stub.enqueue(script('factory-b'));
  stub.enqueue(script('shiadata-seat'));
  stub.enqueue(script(chairText({
    consensus: 'YES',
    falsifiers: ['A live counterexample exists.'],
    briefings: ['Shiadata keeps Hydrogen High.'],
    escalations: ['Staging is blocked until the founder picks a date.'],
  })));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
