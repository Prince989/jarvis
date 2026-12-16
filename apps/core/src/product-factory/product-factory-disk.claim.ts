import { lstat, mkdir, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ProductFactoryConflictError, ProductFactoryValidationError } from './product-factory.errors.js';
import { assertInside, hasCode } from './product-factory-disk.paths.js';

export async function claimProjectDir(root: string, projectId: string): Promise<void> {
  const projectDir = resolve(root, projectId);
  assertInside(root, projectDir, projectId);
  await rejectExisting(projectDir, projectId);
  try {
    await mkdir(projectDir);
  } catch (error: unknown) {
    if (hasCode(error, 'EEXIST')) {
      throw new ProductFactoryConflictError(`Product run already exists: ${projectId}.`);
    }
    throw new ProductFactoryValidationError(`Invalid product path: ${projectId}`);
  }
  assertInside(root, await realpath(projectDir), projectId);
}

async function rejectExisting(projectDir: string, projectId: string): Promise<void> {
  try {
    const existing = await lstat(projectDir);
    if (existing.isSymbolicLink()) {
      throw new ProductFactoryValidationError(`Invalid product path: ${projectId}`);
    }
    throw new ProductFactoryConflictError(`Product run already exists: ${projectId}.`);
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError || error instanceof ProductFactoryConflictError) throw error;
    if (!hasCode(error, 'ENOENT')) {
      throw new ProductFactoryValidationError(`Invalid product path: ${projectId}`);
    }
  }
}
