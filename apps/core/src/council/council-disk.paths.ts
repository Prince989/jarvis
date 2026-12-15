import { lstat, mkdir, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { COUNCIL_HARD_MAX_ROUNDS } from '@jarvis/shared';
import { CouncilProtocolError, CouncilValidationError } from './council.errors.js';
import { assertSafeCouncilId } from './council.ids.js';

export function seatLabel(runId: string, round: number, seatId: string): string {
  assertSafeCouncilId(runId, 'runId');
  assertSafeCouncilId(seatId, 'seatId');
  assertRound(round);
  return `${runId}/round-${round}/seat-${seatId}.md`;
}

export function synthesisLabel(runId: string, round: number): string {
  assertSafeCouncilId(runId, 'runId');
  assertRound(round);
  return `${runId}/round-${round}/synthesis.md`;
}

export function assertRound(round: number): void {
  if (!Number.isInteger(round) || round < 1 || round > COUNCIL_HARD_MAX_ROUNDS) {
    throw new CouncilValidationError('Invalid council round.');
  }
}

export async function ensureRuntimeRoot(runtimeDir: string): Promise<string> {
  try {
    if ((await runtimeLinkState(runtimeDir)) === 'link') {
      throw new CouncilValidationError('Council runtime directory is unavailable.');
    }
    await mkdir(runtimeDir, { recursive: true });
    if ((await runtimeLinkState(runtimeDir)) === 'link') {
      throw new CouncilValidationError('Council runtime directory is unavailable.');
    }
    return await realpath(runtimeDir);
  } catch (error: unknown) {
    if (error instanceof CouncilValidationError) {
      throw error;
    }
    throw new CouncilValidationError('Council runtime directory is unavailable.');
  }
}

async function runtimeLinkState(runtimeDir: string): Promise<'missing' | 'link' | 'real'> {
  try {
    const stat = await lstat(runtimeDir);
    return stat.isSymbolicLink() ? 'link' : 'real';
  } catch (error: unknown) {
    if (hasCode(error, 'ENOENT')) return 'missing';
    throw error;
  }
}

export async function openRuntimeRoot(runtimeDir: string, label: string): Promise<string> {
  try {
    const stat = await lstat(runtimeDir);
    if (stat.isSymbolicLink()) {
      throw new CouncilValidationError(`Invalid council path: ${label}`);
    }
    return await realpath(runtimeDir);
  } catch (error: unknown) {
    if (error instanceof CouncilValidationError) {
      throw error;
    }
    if (hasCode(error, 'ENOENT')) {
      throw new CouncilProtocolError(`Council artifact missing: ${label}`);
    }
    throw new CouncilProtocolError(`Council artifact unreadable: ${label}`);
  }
}

export async function prepareWritablePath(root: string, label: string): Promise<string> {
  const parts = pathParts(label);
  let current = root;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const segment = parts[index];
    if (segment === undefined) {
      throw new CouncilValidationError(`Invalid council path: ${label}`);
    }
    current = await ensureSegment(root, current, segment, label);
  }
  const leafName = parts[parts.length - 1];
  if (leafName === undefined) {
    throw new CouncilValidationError(`Invalid council path: ${label}`);
  }
  const leaf = resolve(current, leafName);
  assertInside(root, leaf, label);
  await rejectLeafSymlink(root, leaf, label);
  return leaf;
}

export async function resolveReadablePath(root: string, label: string): Promise<string> {
  let current = root;
  for (const segment of pathParts(label)) {
    const next = resolve(current, segment);
    assertInside(root, next, label);
    const real = await readSegment(next, label);
    assertInside(root, real, label);
    current = real;
  }
  return current;
}

async function ensureSegment(root: string, current: string, segment: string, label: string): Promise<string> {
  const next = resolve(current, segment);
  assertInside(root, next, label);
  const missing = await missingOrReal(next, label);
  if (missing) {
    try {
      await mkdir(next);
    } catch (error: unknown) {
      if (!hasCode(error, 'EEXIST')) {
        throw new CouncilValidationError(`Invalid council path: ${label}`);
      }
    }
  }
  const real = await readSegment(next, label);
  assertInside(root, real, label);
  return real;
}

async function missingOrReal(path: string, label: string): Promise<boolean> {
  try {
    const stat = await lstat(path);
    if (stat.isSymbolicLink()) {
      throw new CouncilValidationError(`Invalid council path: ${label}`);
    }
    return false;
  } catch (error: unknown) {
    if (error instanceof CouncilValidationError) {
      throw error;
    }
    if (hasCode(error, 'ENOENT')) {
      return true;
    }
    throw new CouncilValidationError(`Invalid council path: ${label}`);
  }
}

async function readSegment(path: string, label: string): Promise<string> {
  try {
    const stat = await lstat(path);
    if (stat.isSymbolicLink()) {
      throw new CouncilValidationError(`Invalid council path: ${label}`);
    }
    return await realpath(path);
  } catch (error: unknown) {
    if (error instanceof CouncilValidationError) {
      throw error;
    }
    if (hasCode(error, 'ENOENT')) {
      throw new CouncilProtocolError(`Council artifact missing: ${label}`);
    }
    throw new CouncilProtocolError(`Council artifact unreadable: ${label}`);
  }
}

async function rejectLeafSymlink(root: string, leaf: string, label: string): Promise<void> {
  try {
    const stat = await lstat(leaf);
    if (stat.isSymbolicLink()) {
      throw new CouncilValidationError(`Invalid council path: ${label}`);
    }
    assertInside(root, await realpath(leaf), label);
  } catch (error: unknown) {
    if (error instanceof CouncilValidationError) {
      throw error;
    }
    if (!hasCode(error, 'ENOENT')) {
      throw new CouncilValidationError(`Invalid council path: ${label}`);
    }
  }
}

function pathParts(label: string): readonly string[] {
  const parts = label.split('/');
  if (parts.length < 2 || parts.some((part) => !isSegment(part))) {
    throw new CouncilValidationError(`Invalid council path: ${label}`);
  }
  return parts;
}

function isSegment(segment: string): boolean {
  return segment.length > 0 && segment !== '.' && segment !== '..' && !segment.includes('\\');
}

export function assertInside(root: string, target: string, label: string): void {
  if (outside(root, target)) {
    throw new CouncilValidationError(`Invalid council path: ${label}`);
  }
}

export function outside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || rel.startsWith('../') || isAbsolute(rel);
}

export function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
