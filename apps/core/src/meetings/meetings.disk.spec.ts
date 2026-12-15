import { access, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MeetingNotFoundError, MeetingProtocolError, MeetingValidationError } from './meeting.errors.js';
import { MeetingsController } from './meetings.controller.js';
import { meetingRequest, openMeeting } from './meetings.spec-support.js';

describe('Meeting disk listing', () => {
  it('skips an orphan directory and maps a duplicate claim to 409', async () => {
    const harness = await openMeeting();
    const controller = new MeetingsController(harness.service, harness.hub);
    try {
      const created = await controller.create(meetingRequest());
      await mkdir(join(harness.dir, 'orphan1'));
      const listed = await harness.service.listSessions();
      expect(listed.map((session) => session.sessionId)).toEqual([created.sessionId]);
      const again = await capture(() => controller.create(meetingRequest()));
      expect(again).toBeInstanceOf(ConflictException);
      if (again instanceof ConflictException) expect(again.getStatus()).toBe(409);
    } finally {
      await harness.cleanup();
    }
  });

  it('does not create a directory when reading a missing session', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'jarvis-meeting-'));
    const missingRuntime = join(parent, 'absent');
    try {
      const store = new MeetingDiskStore(missingRuntime);
      await expect(store.readSession('missing')).rejects.toBeInstanceOf(MeetingNotFoundError);
      await expect(access(missingRuntime)).rejects.toThrow();
      expect(await store.listSessionIds()).toEqual([]);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked runtime dir and hides host paths on ENOTDIR', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'jarvis-meeting-'));
    const real = join(parent, 'real');
    const link = join(parent, 'link');
    const file = join(parent, 'not-dir');
    try {
      await mkdir(real);
      await symlink(real, link, 'junction');
      await writeFile(file, 'x');
      const linked = new MeetingDiskStore(link);
      await expect(linked.listSessionIds()).rejects.toBeInstanceOf(MeetingValidationError);
      const blocked = await capture(() => new MeetingDiskStore(file).listSessionIds());
      expect(blocked).toBeInstanceOf(MeetingProtocolError);
      if (blocked instanceof MeetingProtocolError) {
        expect(blocked.message).toBe('Meeting sessions are unreadable.');
        expect(blocked.message.includes(file)).toBe(false);
      }
      expect(await readdir(real)).toEqual([]);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
