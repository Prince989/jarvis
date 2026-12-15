import { lstat, mkdir, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { CouncilValidationError } from './council.errors.js';
import { assertInside, hasCode } from './council-disk.paths.js';

export async function claimRunDirectory(root: string, runId: string): Promise<void> {
  const runDir = resolve(root, runId);
  assertInside(root, runDir, runId);
  await rejectExistingRun(runDir, runId);
  try {
    await mkdir(runDir);
  } catch (error: unknown) {
    if (hasCode(error, 'EEXIST')) {
      throw new CouncilValidationError(`Council run already exists: ${runId}.`);
    }
    throw new CouncilValidationError(`Invalid council path: ${runId}`);
  }
  assertInside(root, await realpath(runDir), runId);
}

async function rejectExistingRun(runDir: string, runId: string): Promise<void> {
  try {
    const existing = await lstat(runDir);
    if (existing.isSymbolicLink()) {
      throw new CouncilValidationError(`Invalid council path: ${runId}`);
    }
    throw new CouncilValidationError(`Council run already exists: ${runId}.`);
  } catch (error: unknown) {
    if (error instanceof CouncilValidationError) {
      throw error;
    }
    if (!hasCode(error, 'ENOENT')) {
      throw new CouncilValidationError(`Invalid council path: ${runId}`);
    }
  }
}
