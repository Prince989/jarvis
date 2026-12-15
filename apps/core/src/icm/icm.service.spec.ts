import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { IcmDocumentType } from '@jarvis/shared';
import { IcmNotFoundError, IcmPathError } from './icm.errors.js';
import { IcmService } from './icm.service.js';

function workspacesDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../../../workspaces');
}

describe('IcmService', () => {
  const service = new IcmService(workspacesDir());

  it('lists the step 0.4 departments', async () => {
    const departments = await service.listDepartments();
    expect(departments.map((department) => department.id)).toEqual([
      'jarvis',
      'shiadata',
      'product-factory',
    ]);
  });

  it('reads the shiadata Hydrogen (High) lock', async () => {
    const body = await service.readDocument('shiadata', 'guardrails');
    expect(body).toContain('Hydrogen (High)');
  });

  it('reads the founder profile bundle', async () => {
    const profile = await service.readFounderProfile();
    expect(profile.styleAndValues).toContain('# Style and values');
    expect(profile.learnedPreferences).toContain('# Learned preferences');
    expect(profile.weeklyPulse).toContain('# Weekly pulse');
  });

  it('rejects path traversal', async () => {
    await expect(service.readDocument('../GEMINI.md', 'guardrails')).rejects.toBeInstanceOf(
      IcmPathError,
    );
    await expect(service.readDocument('../../package.json', 'agents')).rejects.toBeInstanceOf(
      IcmPathError,
    );
  });

  it('rejects unsafe path segments', async () => {
    await expect(service.readDocument('..', 'agents')).rejects.toBeInstanceOf(IcmPathError);
    await expect(service.readDocument('jarvis\\secret', 'agents')).rejects.toBeInstanceOf(IcmPathError);
    await expect(service.readDocument('jar\0vis', 'agents')).rejects.toBeInstanceOf(IcmPathError);
  });

  it('rejects forged document types at runtime', async () => {
    for (const forged of ['__proto__', 'toString']) {
      const docType: unknown = forged;
      // Forged key: non-HTTP callers can pass values outside IcmDocumentType.
      await expect(service.readDocument('jarvis', docType as IcmDocumentType)).rejects.toBeInstanceOf(
        IcmPathError,
      );
    }
  });

  it('hides the host path when a document is missing', async () => {
    const error = await missing(service.readDocument('product-factory', 'overview'));
    expect(error).toBeInstanceOf(IcmNotFoundError);
    if (error instanceof IcmNotFoundError) {
      expect(error.message).toBe('ICM file not found: product-factory/.overview.md');
      expect(error.message.includes(workspacesDir())).toBe(false);
    }
  });

  it('hides the host path for an unknown department', async () => {
    const error = await missing(service.readDocument('not-a-department', 'agents'));
    expect(error).toBeInstanceOf(IcmNotFoundError);
    if (error instanceof IcmNotFoundError) {
      expect(error.message).toBe('Unknown department: not-a-department');
      expect(error.message.includes(workspacesDir())).toBe(false);
    }
  });
});

describe('IcmService temp dir confinement', () => {
  it('rejects a symlink into a prefix-colliding sibling directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'jarvis-icm-'));
    const evil = `${root}-evil`;
    try {
      await mkdir(join(evil, 'jarvis'), { recursive: true });
      await writeFile(join(evil, 'jarvis', 'GUARDRAILS.md'), 'escaped');
      await symlink(join(evil, 'jarvis'), join(root, 'jarvis'), 'junction');
      const service = new IcmService(root);
      await expect(service.readDocument('jarvis', 'guardrails')).rejects.toBeInstanceOf(IcmPathError);
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(evil, { recursive: true, force: true });
    }
  });

  it('rejects a path that resolves to the workspace root', async () => {
    const root = await mkdtemp(join(tmpdir(), 'jarvis-icm-'));
    try {
      await mkdir(join(root, 'jarvis'), { recursive: true });
      await symlink(root, join(root, 'jarvis', 'GUARDRAILS.md'), 'junction');
      const service = new IcmService(root);
      await expect(service.readDocument('jarvis', 'guardrails')).rejects.toBeInstanceOf(IcmPathError);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('reports a directory document without the host path', async () => {
    const root = await mkdtemp(join(tmpdir(), 'jarvis-icm-'));
    try {
      const nested = join(root, 'jarvis', 'nested');
      await mkdir(nested, { recursive: true });
      await symlink(nested, join(root, 'jarvis', 'AGENTS.md'), 'junction');
      const service = new IcmService(root);
      const error = await missing(service.readDocument('jarvis', 'agents'));
      expect(error).toBeInstanceOf(IcmNotFoundError);
      if (error instanceof IcmNotFoundError) {
        expect(error.message).toBe('ICM file not found: jarvis/AGENTS.md');
        expect(error.message.includes(root)).toBe(false);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function missing(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
  } catch (error: unknown) {
    return error;
  }
  throw new Error('expected a rejection');
}
