import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { AgyStreamEvent, QuotaSnapshot } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { healthyQuotaSnapshots } from '../quota/quota.tokens.js';
import { ProductFactoryConflictError, ProductFactoryExecutionError, ProductFactoryProtocolError } from './product-factory.errors.js';
import { ARCH, BUILD, DESIGN, EVALUATED_AT, PRD, QA_PASS, RELEASE, qaFail, runRequest, script } from './product-factory.fixtures.js';
import { buildInternalLabel, designLabel, releaseLabel } from './product-factory.labels.js';
import { openFactory } from './product-factory.spec-support.js';

describe('product factory lifecycle', () => {
  it('pauses at 90 percent without a quota alert and survives a snapshot failure', async () => {
    let calls = 0;
    const paused = await openFactory(() => {
      calls += 1;
      return calls >= 3 ? used(90) : healthyQuotaSnapshots(EVALUATED_AT);
    });
    try {
      paused.stub.enqueue(script(PRD));
      paused.stub.enqueue(script(ARCH));
      const state = await paused.service.runPipeline(runRequest({ projectId: 'pause' }));
      expect(state.status).toBe('paused-quota');
      expect(state.currentStage).toBe('03_design');
      expect(state.artifacts.map((artifact) => artifact.stage)).toEqual(['01_product', '02_architecture']);
      expect(paused.fallback.notices).toHaveLength(0);
    } finally {
      await paused.cleanup();
    }
    const broken = await openFactory(() => {
      throw new Error('snapshots down');
    });
    try {
      await expect(broken.service.runPipeline(runRequest({ projectId: 'snap' }))).rejects.toThrow(/snapshots down/);
      const saved = await broken.disk.readState('snap');
      expect(saved.status).toBe('aborted');
      expect(saved.currentStage).toBe('01_product');
      expect(saved.qaCycle).toBe(1);
    } finally {
      await broken.cleanup();
    }
  });

  it('records the failing stage when the executor or a gate throws', async () => {
    await expectUnstick([{ kind: 'end', exitCode: 2 }], ProductFactoryExecutionError, '03_design', 1, designLabel('fail'));
    await expectUnstick([{ kind: 'error', message: 'boom' }], ProductFactoryExecutionError, '03_design', 1, designLabel('fail'));
    await expectUnstick([{ kind: 'data', data: 'partial' }], ProductFactoryExecutionError, '03_design', 1, designLabel('fail'));
    const rejected = await openFactory(undefined, undefined, {
      executor: {
        async *run(): AsyncIterable<AgyStreamEvent> {
          throw new Error('rejected stream');
        },
      },
    });
    try {
      await expect(rejected.service.runPipeline(runRequest({ projectId: 'fail' }))).rejects.toThrow(/rejected stream/);
      expect((await rejected.disk.readState('fail')).currentStage).toBe('01_product');
      await rm(join(rejected.dir, 'fail'), { recursive: true, force: true });
      rejected.stub.enqueue(script(PRD));
      await expect(rejected.service.runPipeline(runRequest({ projectId: 'fail' }))).rejects.toThrow();
      expect((await rejected.disk.readState('fail')).projectId).toBe('fail');
    } finally {
      await rejected.cleanup();
    }
    const design = await openFactory();
    try {
      design.stub.enqueue(script(PRD));
      design.stub.enqueue(script(ARCH));
      design.stub.enqueue(script('TODO'));
      await expect(design.service.runPipeline(runRequest({ projectId: 'gate' }))).rejects.toBeInstanceOf(ProductFactoryProtocolError);
      const saved = await design.disk.readState('gate');
      expect(saved.status).toBe('aborted');
      expect(saved.currentStage).toBe('03_design');
      expect(saved.qaCycle).toBe(1);
      await expect(design.disk.readText(designLabel('gate'))).rejects.toThrow();
    } finally {
      await design.cleanup();
    }
    const cycle = await openFactory();
    try {
      for (const body of [PRD, ARCH, DESIGN, BUILD, qaFail(), '## Implementation Details\nOnly code.']) cycle.stub.enqueue(script(body));
      await expect(cycle.service.runPipeline(runRequest({ projectId: 'cycle' }))).rejects.toBeInstanceOf(ProductFactoryProtocolError);
      const saved = await cycle.disk.readState('cycle');
      expect(saved.status).toBe('aborted');
      expect(saved.currentStage).toBe('04_build');
      expect(saved.qaCycle).toBe(2);
      await expect(cycle.disk.readText(buildInternalLabel('cycle', 2))).rejects.toThrow();
    } finally {
      await cycle.cleanup();
    }
  });

  it('keeps one run per project and aborts before the sign-off file', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let opened = false;
    const seen = new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        if (opened) {
          clearInterval(timer);
          resolve();
        }
      }, 5);
    });
    const harness = await openFactory(async () => {
      if (!opened) {
        opened = true;
        await gate;
      }
      return healthyQuotaSnapshots(EVALUATED_AT);
    });
    try {
      harness.stub.enqueue(script(PRD));
      const first = harness.service.runPipeline(runRequest({ projectId: 'lock' }));
      await seen;
      await expect(harness.service.runPipeline(runRequest({ projectId: 'lock' }))).rejects.toBeInstanceOf(ProductFactoryConflictError);
      release();
      await expect(first).rejects.toThrow();
      harness.stub.enqueue(script(PRD));
      await expect(harness.service.runPipeline(runRequest({ projectId: 'other' }))).rejects.toThrow();
      expect((await harness.disk.readState('other')).projectId).toBe('other');
    } finally {
      release();
      await harness.cleanup();
    }
    const controller = new AbortController();
    const live = await openFactory(undefined, undefined, {
      onRun: (request) => {
        if (request.taskRef.endsWith(':03_design:c1')) controller.abort();
      },
      afterRun: (request) => {
        if (request.taskRef.endsWith(':06_release:c1')) controller.abort();
      },
    });
    try {
      live.stub.enqueue(script(PRD));
      live.stub.enqueue(script(ARCH));
      live.stub.enqueue(script(DESIGN));
      const mid = await live.service.runPipeline(runRequest({ projectId: 'stream', signal: controller.signal }));
      expect(mid.status).toBe('aborted');
      expect(mid.currentStage).toBe('03_design');
      await expect(live.disk.readText(designLabel('stream'))).rejects.toThrow();
    } finally {
      await live.cleanup();
    }
    const lateController = new AbortController();
    const late = await openFactory(undefined, undefined, {
      afterRun: (request) => {
        if (request.taskRef.endsWith(':06_release:c1')) lateController.abort();
      },
    });
    try {
      for (const body of [PRD, ARCH, DESIGN, BUILD, QA_PASS, RELEASE]) late.stub.enqueue(script(body));
      const state = await late.service.runPipeline(runRequest({ projectId: 'sign', signal: lateController.signal }));
      expect(state.status).toBe('aborted');
      await expect(late.disk.readText(releaseLabel('sign'))).rejects.toThrow();
    } finally {
      await late.cleanup();
    }
  });

});

async function expectUnstick(
  events: readonly AgyStreamEvent[],
  errorType: typeof ProductFactoryExecutionError,
  stage: string,
  cycle: number,
  missing: string,
): Promise<void> {
  const harness = await openFactory();
  try {
    harness.stub.enqueue(script(PRD));
    harness.stub.enqueue(script(ARCH));
    harness.stub.enqueue(events);
    await expect(harness.service.runPipeline(runRequest({ projectId: 'fail' }))).rejects.toBeInstanceOf(errorType);
    const saved = await harness.disk.readState('fail');
    expect(saved.status).toBe('aborted');
    expect(saved.currentStage).toBe(stage);
    expect(saved.qaCycle).toBe(cycle);
    await expect(harness.disk.readText(missing)).rejects.toThrow();
    await rm(join(harness.dir, 'fail'), { recursive: true, force: true });
    harness.stub.enqueue(script(PRD));
    await expect(harness.service.runPipeline(runRequest({ projectId: 'fail' }))).rejects.toThrow();
    expect((await harness.disk.readState('fail')).projectId).toBe('fail');
  } finally {
    await harness.cleanup();
  }
}

function used(percent: number): readonly QuotaSnapshot[] {
  return healthyQuotaSnapshots(EVALUATED_AT).map((snapshot) =>
    snapshot.departmentId === 'product-factory' ? { ...snapshot, limit: 100, used: percent } : snapshot,
  );
}
