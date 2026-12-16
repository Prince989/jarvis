import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import { ProductFactoryProtocolError, ProductFactoryValidationError } from './product-factory.errors.js';

describe('ProductFactoryDiskStore confinement', () => {
  it('rejects escaped links and unreadable leaves without a host path', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'jarvis-factory-'));
    const runtime = join(parent, 'runtime');
    const outside = join(parent, 'outside');
    const fileRoot = join(parent, 'file-root');
    try {
      await mkdir(runtime);
      await mkdir(outside);
      await symlink(outside, join(runtime, 'linked'), 'junction');
      const store = new ProductFactoryDiskStore(runtime);
      const ancestor = await capture(() => store.claimProject('linked'));
      expect(ancestor).toBeInstanceOf(ProductFactoryValidationError);
      expect(text(ancestor).includes(parent)).toBe(false);

      await store.claimProject('queue');
      await mkdir(join(runtime, 'queue', '04_build'));
      await symlink(outside, join(runtime, 'queue', '04_build', 'cycle-1'), 'junction');
      const cycle = await capture(() => store.writeText('queue/04_build/cycle-1/BUILD_INTERNAL.md', 'text\n'));
      expect(cycle).toBeInstanceOf(ProductFactoryValidationError);
      expect(text(cycle).includes(parent)).toBe(false);

      await mkdir(join(runtime, 'queue', '01_product'));
      await symlink(outside, join(runtime, 'queue', '01_product', 'PRD.md'), 'junction');
      const leaf = await capture(() => store.writeText('queue/01_product/PRD.md', 'text\n'));
      expect(leaf).toBeInstanceOf(ProductFactoryValidationError);
      expect(text(leaf).includes(outside)).toBe(false);

      await writeFile(fileRoot, 'not-a-directory');
      const enotdir = await capture(() => new ProductFactoryDiskStore(fileRoot).listProjectIds());
      expect(enotdir).toBeInstanceOf(ProductFactoryProtocolError);
      expect(text(enotdir).includes(fileRoot)).toBe(false);

      await mkdir(join(runtime, 'queue', '02_architecture', 'ARCH.md'), { recursive: true });
      const eisdir = await capture(() => store.readText('queue/02_architecture/ARCH.md'));
      expect(eisdir).toBeInstanceOf(ProductFactoryProtocolError);
      expect(text(eisdir)).toContain('queue/02_architecture/ARCH.md');
      expect(text(eisdir).includes(runtime)).toBe(false);
      const unwritable = await capture(() => store.writeText('queue/02_architecture/ARCH.md', 'text\n'));
      expect(unwritable).toBeInstanceOf(ProductFactoryProtocolError);
      expect(text(unwritable)).toContain('unwritable');
      expect(text(unwritable).includes(runtime)).toBe(false);

      await expect(store.writeText('queue/02_architecture/NOTES.md', '   ')).rejects.toThrow(/empty/);
      await mkdir(join(runtime, 'queue', '03_design'), { recursive: true });
      await writeFile(join(runtime, 'queue', '03_design', 'DESIGN.md'), ' \n');
      const blank = await capture(() => store.readText('queue/03_design/DESIGN.md'));
      expect(blank).toBeInstanceOf(ProductFactoryProtocolError);
      expect(text(blank).includes(runtime)).toBe(false);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});

function text(error: unknown): string {
  return error instanceof Error ? error.message : '';
}

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
