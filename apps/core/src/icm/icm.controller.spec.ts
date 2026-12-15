import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { IcmController } from './icm.controller.js';
import { IcmService } from './icm.service.js';

function workspacesDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../../../workspaces');
}

describe('IcmController', () => {
  const controller = new IcmController(new IcmService(workspacesDir()));

  it('maps an unknown document type to HTTP 400', async () => {
    const error = await capture(() => controller.readDocument('jarvis', 'toString'));
    expect(error).toBeInstanceOf(BadRequestException);
    if (error instanceof BadRequestException) {
      expect(error.getStatus()).toBe(400);
    }
  });

  it('maps a path escape to HTTP 400', async () => {
    const error = await capture(() => controller.readDocument('..', 'guardrails'));
    expect(error).toBeInstanceOf(BadRequestException);
    if (error instanceof BadRequestException) {
      expect(error.getStatus()).toBe(400);
    }
  });

  it('maps a missing document to HTTP 404 without the host path', async () => {
    const error = await capture(() => controller.readDocument('product-factory', 'overview'));
    expect(error).toBeInstanceOf(NotFoundException);
    if (error instanceof NotFoundException) {
      expect(error.getStatus()).toBe(404);
      expect(JSON.stringify(error.getResponse()).includes(workspacesDir())).toBe(false);
    }
  });

  it('maps an unknown department to HTTP 404 without the host path', async () => {
    const error = await capture(() => controller.readDocument('not-a-department', 'agents'));
    expect(error).toBeInstanceOf(NotFoundException);
    if (error instanceof NotFoundException) {
      expect(error.getStatus()).toBe(404);
      expect(JSON.stringify(error.getResponse()).includes(workspacesDir())).toBe(false);
    }
  });
});

async function capture(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (error: unknown) {
    return error;
  }
  throw new Error('expected a rejection');
}
