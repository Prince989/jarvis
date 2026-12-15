import { mkdir, mkdtemp, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CreateMeetingRequest, DepartmentId } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MeetingConflictError, MeetingValidationError } from './meeting.errors.js';
import { chairText, meetingRequest, openMeeting, script, seat, snapshots } from './meetings.spec-support.js';

describe('MeetingsService guards', () => {
  it('rejects a shiadata model other than hydrogen-high before disk', async () => {
    const harness = await openMeeting();
    try {
      await expect(harness.service.createSession(shiadataMeeting({
        chair: { role: 'Chair', departmentId: 'shiadata', model: 'hydrogen-high' },
        seats: [seat('seat-a', 'shiadata', 'hydrogen-high'), seat('seat-b', 'shiadata', 'argon')],
      }))).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
      await expect(harness.service.createSession(shiadataMeeting({
        chair: { role: 'Chair', departmentId: 'shiadata', model: 'flash' },
        seats: [seat('seat-a', 'shiadata', 'hydrogen-high')],
      }))).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
      expect(await readdir(harness.dir)).toEqual([]);
    } finally {
      await harness.cleanup();
    }
  });

  it('pauses jarvis with fallback and shiadata without it', async () => {
    await expectPause('jarvis', true);
    await expectPause('shiadata', false);
  });

  it('rejects a concurrent turn, an empty finalize, and unsafe ids', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const harness = await openMeeting(undefined, async function* () {
      calls += 1;
      yield { kind: 'data', data: calls === 3 ? chairText({ falsifiers: ['kept'], questions: ['next'] }) : 'held' };
      await gate;
      yield { kind: 'end', exitCode: 0 };
    });
    try {
      const session = await harness.service.createSession(meetingRequest());
      const pending = harness.service.postTurn(session.sessionId, { speaker: 'founder', message: 'go' });
      while (harness.prompts.length < 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      await expect(
        harness.service.postTurn(session.sessionId, { speaker: 'founder', message: 'again' }),
      ).rejects.toBeInstanceOf(MeetingConflictError);
      release?.();
      await pending;
      const empty = await harness.service.createSession(meetingRequest({ sessionId: 'meet2' }));
      await expect(harness.service.finalizeSession(empty.sessionId)).rejects.toBeInstanceOf(MeetingConflictError);
      await expect(harness.service.createSession(meetingRequest({ sessionId: '../evil' }))).rejects.toBeInstanceOf(
        MeetingValidationError,
      );
      await expect(
        harness.service.createSession(meetingRequest({ seats: [seat('Seat-A'), seat('seat-b')] })),
      ).rejects.toBeInstanceOf(MeetingValidationError);
    } finally {
      release?.();
      await harness.cleanup();
    }
  });

  it('rejects a session symlink that leaves the runtime dir', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-meeting-'));
    const evil = `${dir}-evil`;
    try {
      await mkdir(evil, { recursive: true });
      await symlink(evil, join(dir, 'meet1'), 'junction');
      const store = new MeetingDiskStore(dir);
      await expect(store.writeSeatReply('meet1', 1, 'seat-a', 'secret')).rejects.toBeInstanceOf(MeetingValidationError);
      expect(await readdir(evil)).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(evil, { recursive: true, force: true });
    }
  });
});

function shiadataMeeting(overrides: Partial<CreateMeetingRequest>): CreateMeetingRequest {
  return meetingRequest({
    mode: 'team-internal',
    departmentId: 'shiadata',
    convener: { kind: 'team-lead', label: 'Shiadata lead', departmentId: 'shiadata' },
    trigger: 'team-sync',
    triggerReason: 'Internal review.',
    chair: { role: 'Chair', departmentId: 'shiadata', model: 'hydrogen-high' },
    seats: [seat('seat-a', 'shiadata'), seat('seat-b', 'shiadata')],
    ...overrides,
  });
}

async function expectPause(departmentId: DepartmentId, notify: boolean): Promise<void> {
  let calls = 0;
  const harness = await openMeeting(undefined, undefined, () => {
    calls += 1;
    return snapshots(departmentId, calls === 1 ? 0 : 100);
  });
  try {
    harness.stub.enqueue(script('kept'));
    harness.stub.enqueue(script('should-not-run'));
    const session = await harness.service.createSession(
      departmentId === 'shiadata' ? shiadataMeeting({}) : meetingRequest(),
    );
    const paused = await harness.service.postTurn(session.sessionId, { speaker: 'founder', message: 'go' });
    expect(paused.status).toBe('paused-quota');
    expect(harness.prompts).toHaveLength(1);
    expect(harness.fallback.notices).toHaveLength(notify ? 1 : 0);
    const banner = harness.adapters.find((adapter) => adapter.channel === 'in-app-banner');
    expect(banner?.sent).toHaveLength(notify ? 1 : 0);
  } finally {
    await harness.cleanup();
  }
}
