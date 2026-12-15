import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CouncilDiskStore } from './council-disk.store.js';
import { CouncilProtocolError, CouncilValidationError } from './council.errors.js';

describe('CouncilDiskStore', () => {
  it('rejects unsafe ids and a symlink that leaves the runtime dir', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-council-'));
    const evil = `${dir}-evil`;
    const store = new CouncilDiskStore(dir);
    try {
      await expect(store.writeSeatSubmission('../evil', 1, 'seat-a', 'secret')).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      await expect(store.writeSeatSubmission('run1', 1, 'a/b', 'secret')).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      await mkdir(evil, { recursive: true });
      await mkdir(join(dir, 'run1'), { recursive: true });
      await symlink(evil, join(dir, 'run1', 'round-1'), 'junction');
      await expect(store.writeSeatSubmission('run1', 1, 'seat-a', 'secret')).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      expect(await readdir(evil)).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(evil, { recursive: true, force: true });
    }
  });

  it('fails the disk gate when a seat artifact is missing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-council-'));
    const store = new CouncilDiskStore(dir);
    try {
      await store.writeSeatSubmission('run1', 1, 'seat-a', 'present');
      await expect(store.readRoundSubmissions('run1', 1, ['seat-a', 'seat-b'])).rejects.toThrow(
        /Council artifact missing: run1\/round-1\/seat-seat-b.md/,
      );
      try {
        await store.readRoundSubmissions('run1', 1, ['seat-a', 'seat-b']);
      } catch (error: unknown) {
        expect(error).toBeInstanceOf(CouncilProtocolError);
        if (error instanceof CouncilProtocolError) {
          expect(error.message.includes(dir)).toBe(false);
        }
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects a run symlink, a leaf symlink, and an existing run', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-council-'));
    const evil = `${dir}-evil`;
    const store = new CouncilDiskStore(dir);
    try {
      await mkdir(evil, { recursive: true });
      await symlink(evil, join(dir, 'run1'), 'junction');
      await expect(store.claimRunDir('run1')).rejects.toBeInstanceOf(CouncilValidationError);
      await expect(store.writeSeatSubmission('run1', 1, 'seat-a', 'secret')).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      expect(await readdir(evil)).toEqual([]);
      await rm(join(dir, 'run1'));
      await store.claimRunDir('run1');
      await expect(store.claimRunDir('run1')).rejects.toThrow(/already exists/);
      await mkdir(join(dir, 'run1', 'round-1'));
      await symlink(evil, join(dir, 'run1', 'round-1', 'seat-seat-a.md'), 'junction');
      await expect(store.writeSeatSubmission('run1', 1, 'seat-a', 'secret')).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      expect(await readdir(evil)).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(evil, { recursive: true, force: true });
    }
  });

  it('does not create a missing run while reading', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-council-'));
    const store = new CouncilDiskStore(dir);
    try {
      const before = await readdir(dir);
      await expect(store.readSynthesis('run1', 1)).rejects.toBeInstanceOf(CouncilProtocolError);
      expect(await readdir(dir)).toEqual(before);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects empty artifacts, bad rounds, duplicates, and an unwritable leaf', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-council-'));
    const store = new CouncilDiskStore(dir);
    try {
      await expect(store.writeSeatSubmission('run1', 1, 'seat-a', '   ')).rejects.toThrow(/empty/);
      for (const round of [0, 4, 1.5]) {
        await expect(store.writeSeatSubmission('run1', round, 'seat-a', 'body')).rejects.toBeInstanceOf(
          CouncilValidationError,
        );
      }
      await store.writeSeatSubmission('run1', 1, 'seat-a', 'body');
      await writeFile(join(dir, 'run1', 'round-1', 'seat-seat-a.md'), '  ');
      await expect(store.readRoundSubmissions('run1', 1, ['seat-a'])).rejects.toThrow(/empty/);
      await writeFile(join(dir, 'run1', 'round-1', 'seat-seat-a.md'), 'body');
      await expect(store.readRoundSubmissions('run1', 1, ['seat-a', 'seat-a'])).rejects.toThrow(/Duplicate seat/);
      await mkdir(join(dir, 'run1', 'round-1', 'synthesis.md'));
      const failed = store.writeSynthesis('run1', 1, 'text');
      await expect(failed).rejects.toBeInstanceOf(CouncilProtocolError);
      await expect(failed).rejects.toThrow(/Council artifact unwritable: run1\/round-1\/synthesis.md/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects a symlinked runtime directory', async () => {
    const real = await mkdtemp(join(tmpdir(), 'jarvis-council-real-'));
    const link = `${real}-link`;
    try {
      await symlink(real, link, 'junction');
      const store = new CouncilDiskStore(link);
      await expect(store.claimRunDir('run1')).rejects.toBeInstanceOf(CouncilValidationError);
      expect(await readdir(real)).toEqual([]);
    } finally {
      await rm(real, { recursive: true, force: true });
      await rm(link, { recursive: true, force: true });
    }
  });
});
