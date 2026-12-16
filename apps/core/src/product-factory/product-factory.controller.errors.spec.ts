import { BadGatewayException, BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import type { AgyStreamEvent } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { ARCH, PRD, runRequest, script } from './product-factory.fixtures.js';
import { stateLabel } from './product-factory.labels.js';
import { ProductFactoryController } from './product-factory.controller.js';
import { openFactory } from './product-factory.spec-support.js';

describe('ProductFactoryController errors', () => {
  it('maps protocol and executor failures without a host path', async () => {
    const harness = await openFactory();
    const controller = new ProductFactoryController(harness.service, harness.hub);
    try {
      const created = await controller.create(runRequest({ projectId: 'proto' }));
      harness.stub.enqueue(script(PRD));
      harness.stub.enqueue(script(ARCH));
      harness.stub.enqueue(script('TODO'));
      const protocol = await capture(() => controller.execute(created.projectId, {}));
      expect(protocol).toBeInstanceOf(UnprocessableEntityException);
      expect(text(protocol).includes(harness.dir)).toBe(false);
      const exit = await openFactory();
      try {
        const run = await new ProductFactoryController(exit.service, exit.hub).create(runRequest({ projectId: 'exit' }));
        exit.stub.enqueue([{ kind: 'end', exitCode: 2 }]);
        const failed = await capture(() => new ProductFactoryController(exit.service, exit.hub).execute(run.projectId, {}));
        expect(failed).toBeInstanceOf(BadGatewayException);
        expect(text(failed).includes(exit.dir)).toBe(false);
      } finally {
        await exit.cleanup();
      }
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects bad artifact queries and execute bodies, then closes the stream after an unexpected failure', async () => {
    const harness = await openFactory(undefined, undefined, {
      executor: {
        async *run(): AsyncIterable<AgyStreamEvent> {
          throw new Error(`boom ${harness.dir}`);
        },
      },
    });
    const controller = new ProductFactoryController(harness.service, harness.hub);
    try {
      const created = await controller.create(runRequest({ projectId: 'boom' }));
      const stateFile = await capture(() => controller.artifact(created.projectId, stateLabel(created.projectId)));
      expect(stateFile).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.artifact(created.projectId, undefined))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.artifact(created.projectId, '   '))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.artifact(created.projectId, ['a', 'b']))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.artifact(created.projectId, 'queue\\secret'))).toBeInstanceOf(BadRequestException);
      expect(text(stateFile).includes(harness.dir)).toBe(false);
      expect(await capture(() => controller.execute(created.projectId, null))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.execute(created.projectId, []))).toBeInstanceOf(BadRequestException);
      expect(await capture(() => controller.execute(created.projectId, { evaluatedAt: ' ' }))).toBeInstanceOf(BadRequestException);
      const kinds: string[] = [];
      harness.hub.frames(created.projectId).subscribe((frame) => kinds.push(frame.event.kind));
      const failed = await capture(() => controller.execute(created.projectId, {}));
      expect(failed).toBeInstanceOf(BadGatewayException);
      expect(text(failed)).toContain('Product run failed.');
      expect(text(failed).includes(harness.dir)).toBe(false);
      expect(kinds).toContain('error');
      expect(kinds).toContain('aborted');
      expect(harness.hub.hasLiveSubject(created.projectId)).toBe(false);
    } finally {
      await harness.cleanup();
    }
  });
});

function text(error: unknown): string {
  if (isHttpError(error)) return JSON.stringify(error.getResponse());
  return error instanceof Error ? error.message : '';
}

function isHttpError(error: unknown): error is { getResponse(): string | object } {
  return typeof error === 'object' && error !== null && 'getResponse' in error && typeof error.getResponse === 'function';
}

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
