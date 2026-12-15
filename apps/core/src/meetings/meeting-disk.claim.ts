import { lstat, mkdir, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MeetingConflictError, MeetingValidationError } from './meeting.errors.js';
import { assertInside, hasCode } from './meeting-disk.paths.js';

export async function claimSessionDirectory(root: string, sessionId: string): Promise<void> {
  const sessionDir = resolve(root, sessionId);
  assertInside(root, sessionDir, sessionId);
  await rejectExistingSession(sessionDir, sessionId);
  try {
    await mkdir(sessionDir);
  } catch (error: unknown) {
    if (hasCode(error, 'EEXIST')) {
      throw new MeetingConflictError(`Meeting session already exists: ${sessionId}.`);
    }
    throw new MeetingValidationError(`Invalid meeting path: ${sessionId}`);
  }
  assertInside(root, await realpath(sessionDir), sessionId);
}

async function rejectExistingSession(sessionDir: string, sessionId: string): Promise<void> {
  try {
    const existing = await lstat(sessionDir);
    if (existing.isSymbolicLink()) {
      throw new MeetingValidationError(`Invalid meeting path: ${sessionId}`);
    }
    throw new MeetingConflictError(`Meeting session already exists: ${sessionId}.`);
  } catch (error: unknown) {
    if (error instanceof MeetingValidationError || error instanceof MeetingConflictError) {
      throw error;
    }
    if (!hasCode(error, 'ENOENT')) {
      throw new MeetingValidationError(`Invalid meeting path: ${sessionId}`);
    }
  }
}
