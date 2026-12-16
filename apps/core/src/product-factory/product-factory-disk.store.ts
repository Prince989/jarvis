import { readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { ProductRunState } from '@jarvis/shared';
import { claimProjectDir } from './product-factory-disk.claim.js';
import {
  assertInside,
  ensureRuntimeRoot,
  hasCode,
  openRuntimeRoot,
  prepareWritablePath,
  resolveReadablePath,
} from './product-factory-disk.paths.js';
import {
  ProductFactoryNotFoundError,
  ProductFactoryProtocolError,
  ProductFactoryValidationError,
} from './product-factory.errors.js';
import { assertSafeProductId } from './product-factory.ids.js';
import { stateLabel } from './product-factory.labels.js';
import { PRODUCT_FACTORY_RUNTIME_DIR } from './product-factory.tokens.js';
import { parseProductRunState } from './product-factory.state.js';

@Injectable()
export class ProductFactoryDiskStore {
  constructor(@Inject(PRODUCT_FACTORY_RUNTIME_DIR) private readonly runtimeDir: string) {}

  async claimProject(projectId: string): Promise<void> {
    assertSafeProductId(projectId, 'projectId');
    await claimProjectDir(await ensureRuntimeRoot(this.runtimeDir), projectId);
  }

  async writeState(state: ProductRunState): Promise<void> {
    await this.writeText(stateLabel(state.projectId), `${JSON.stringify(state, null, 2)}\n`);
  }

  async readState(projectId: string): Promise<ProductRunState> {
    assertSafeProductId(projectId, 'projectId');
    try {
      return parseProductRunState(await this.readText(stateLabel(projectId)));
    } catch (error: unknown) {
      if (error instanceof ProductFactoryProtocolError && error.message.includes('missing')) {
        throw new ProductFactoryNotFoundError(`Product run not found: ${projectId}.`);
      }
      throw error;
    }
  }

  async writeText(label: string, body: string): Promise<string> {
    if (body.trim() === '') throw new ProductFactoryProtocolError(`Product artifact is empty: ${label}`);
    const root = await ensureRuntimeRoot(this.runtimeDir);
    const target = await prepareWritablePath(root, label);
    try {
      await writeFile(target, body, 'utf8');
      assertInside(root, await realpath(target), label);
    } catch (error: unknown) {
      if (error instanceof ProductFactoryValidationError || error instanceof ProductFactoryProtocolError) throw error;
      throw new ProductFactoryProtocolError(`Product artifact unwritable: ${label}`);
    }
    return label;
  }

  async readArtifact(label: string): Promise<string> {
    return this.readText(label);
  }

  async readText(label: string): Promise<string> {
    const root = await openRuntimeRoot(this.runtimeDir);
    const target = await resolveReadablePath(root, label);
    let body = '';
    try {
      body = await readFile(target, 'utf8');
    } catch {
      throw new ProductFactoryProtocolError(`Product artifact unreadable: ${label}`);
    }
    if (body.trim() === '') throw new ProductFactoryProtocolError(`Product artifact is empty: ${label}`);
    return body;
  }

  async listProjectIds(): Promise<readonly string[]> {
    try {
      const root = await openRuntimeRoot(this.runtimeDir);
      const entries = await readdir(root, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
        .map((entry) => entry.name)
        .filter((name) => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(name))
        .sort();
    } catch (error: unknown) {
      if (error instanceof ProductFactoryProtocolError && error.message.includes('missing')) return [];
      if (error instanceof ProductFactoryValidationError || error instanceof ProductFactoryProtocolError) throw error;
      if (hasCode(error, 'ENOENT')) return [];
      throw new ProductFactoryProtocolError('Product runs are unreadable.');
    }
  }
}
