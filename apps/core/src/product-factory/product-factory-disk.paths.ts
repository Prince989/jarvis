import { lstat, mkdir, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { ProductFactoryProtocolError, ProductFactoryValidationError } from './product-factory.errors.js';

export async function ensureRuntimeRoot(runtimeDir: string): Promise<string> {
  try {
    if ((await linkState(runtimeDir)) === 'link') {
      throw new ProductFactoryValidationError('Product runtime directory is unavailable.');
    }
    await mkdir(runtimeDir, { recursive: true });
    if ((await linkState(runtimeDir)) === 'link') {
      throw new ProductFactoryValidationError('Product runtime directory is unavailable.');
    }
    return await realpath(runtimeDir);
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError) throw error;
    throw new ProductFactoryValidationError('Product runtime directory is unavailable.');
  }
}

export async function openRuntimeRoot(runtimeDir: string): Promise<string> {
  try {
    const stat = await lstat(runtimeDir);
    if (stat.isSymbolicLink()) {
      throw new ProductFactoryValidationError('Invalid product path: projects');
    }
    return await realpath(runtimeDir);
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError) throw error;
    if (hasCode(error, 'ENOENT')) throw new ProductFactoryProtocolError('Product artifact missing: projects');
    throw new ProductFactoryProtocolError('Product runs are unreadable.');
  }
}

export async function prepareWritablePath(root: string, label: string): Promise<string> {
  const parts = pathParts(label);
  let current = root;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const segment = parts[index];
    if (segment === undefined) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
    current = await ensureSegment(root, current, segment, label);
  }
  const leafName = parts[parts.length - 1];
  if (leafName === undefined) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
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

async function linkState(runtimeDir: string): Promise<'missing' | 'link' | 'real'> {
  try {
    const stat = await lstat(runtimeDir);
    return stat.isSymbolicLink() ? 'link' : 'real';
  } catch (error: unknown) {
    if (hasCode(error, 'ENOENT')) return 'missing';
    throw error;
  }
}

async function ensureSegment(root: string, current: string, segment: string, label: string): Promise<string> {
  const next = resolve(current, segment);
  assertInside(root, next, label);
  if (await missingOrReal(next, label)) {
    try {
      await mkdir(next);
    } catch (error: unknown) {
      if (!hasCode(error, 'EEXIST')) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
    }
  }
  const real = await readSegment(next, label);
  assertInside(root, real, label);
  return real;
}

async function missingOrReal(path: string, label: string): Promise<boolean> {
  try {
    const stat = await lstat(path);
    if (stat.isSymbolicLink()) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
    return false;
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError) throw error;
    if (hasCode(error, 'ENOENT')) return true;
    throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
  }
}

async function readSegment(path: string, label: string): Promise<string> {
  try {
    const stat = await lstat(path);
    if (stat.isSymbolicLink()) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
    return await realpath(path);
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError) throw error;
    if (hasCode(error, 'ENOENT')) throw new ProductFactoryProtocolError(`Product artifact missing: ${label}`);
    throw new ProductFactoryProtocolError(`Product artifact unreadable: ${label}`);
  }
}

async function rejectLeafSymlink(root: string, leaf: string, label: string): Promise<void> {
  try {
    const stat = await lstat(leaf);
    if (stat.isSymbolicLink()) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
    assertInside(root, await realpath(leaf), label);
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError) throw error;
    if (!hasCode(error, 'ENOENT')) throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
  }
}

function pathParts(label: string): readonly string[] {
  const parts = label.split('/');
  if (parts.length < 2 || parts.some((part) => !isSegment(part))) {
    throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
  }
  return parts;
}

function isSegment(segment: string): boolean {
  return segment.length > 0 && segment !== '.' && segment !== '..' && !segment.includes('\\');
}

export function assertInside(root: string, target: string, label: string): void {
  const rel = relative(root, target);
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || rel.startsWith('../') || isAbsolute(rel)) {
    throw new ProductFactoryValidationError(`Invalid product path: ${label}`);
  }
}

export function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
