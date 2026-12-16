import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ARCH, BUILD, DESIGN, PRD, QA_PASS, RELEASE, runRequest, script } from './product-factory.fixtures.js';
import { prdLabel } from './product-factory.labels.js';
import { ProductFactoryController } from './product-factory.controller.js';
import { ProductFactoryEventsHub } from './product-factory-events.hub.js';
import { openFactory } from './product-factory.spec-support.js';

describe('ProductFactoryController', () => {
  it('creates a run, rejects bad bodies, and serves a recorded artifact', async () => {
    const harness = await openFactory();
    const controller = new ProductFactoryController(harness.service, harness.hub);
    try {
      const created = await controller.create(runRequest());
      expect(created.status).toBe('created');
      const duplicate = await capture(() => controller.create(runRequest()));
      expect(duplicate).toBeInstanceOf(ConflictException);
      const invalid = await capture(() => controller.create(null));
      expect(invalid).toBeInstanceOf(BadRequestException);
      const missing = await capture(() => controller.execute('missing', {}));
      expect(missing).toBeInstanceOf(NotFoundException);
      await harness.disk.writeState({ ...created, status: 'released' });
      const blocked = await capture(() => controller.execute(created.projectId, {}));
      expect(blocked).toBeInstanceOf(ConflictException);
      await harness.disk.writeState(created);
      for (const body of [PRD, ARCH, DESIGN, BUILD, QA_PASS, RELEASE]) harness.stub.enqueue(script(body));
      const released = await controller.execute(created.projectId, { evaluatedAt: '2026-12-16T00:00:00.000Z' });
      expect(released.status).toBe('released');
      expect(released.createdAt).toBe(created.createdAt);
      expect(released.updatedAt).toBe('2026-12-16T00:00:00.000Z');
      expect(await controller.list()).toHaveLength(1);
      expect((await controller.read(created.projectId)).projectId).toBe(created.projectId);
      const artifact = await controller.artifact(created.projectId, prdLabel(created.projectId));
      expect(artifact.content).toContain('Problem');
      const traversal = await capture(() => controller.artifact(created.projectId, '../secret'));
      expect(traversal).toBeInstanceOf(BadRequestException);
      const unsafe = await capture(() => controller.events('Bad Id'));
      expect(unsafe).toBeInstanceOf(BadRequestException);
      const absent = await capture(() => controller.events('missing'));
      expect(absent).toBeInstanceOf(NotFoundException);
      const frames = await controller.events(created.projectId);
      let completed = false;
      frames.subscribe({ complete: () => { completed = true; } });
      expect(completed).toBe(true);
      expect(harness.hub.hasLiveSubject(created.projectId)).toBe(false);
      const coldHub = new ProductFactoryEventsHub();
      const restarted = new ProductFactoryController(harness.service, coldHub);
      const replay = await restarted.events(created.projectId);
      let restartedDone = false;
      replay.subscribe({ complete: () => { restartedDone = true; } });
      expect(restartedDone).toBe(true);
      expect(coldHub.hasLiveSubject(created.projectId)).toBe(false);
    } finally {
      await harness.cleanup();
    }
  });
});

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
