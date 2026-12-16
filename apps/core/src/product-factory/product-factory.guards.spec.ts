import { access, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BLOCKING_ALERT_CHANNELS, type QuotaSnapshot } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { AlertDispatcherService, type AlertDispatchReport } from '../alerts/alert-dispatcher.service.js';
import { InMemoryAlertChannelAdapter, InMemoryEmergencyFallbackNotifier } from '../alerts/in-memory-alert.adapter.js';
import { StubAgyExecutor } from '../executor/stub-agy.executor.js';
import { healthyQuotaSnapshots } from '../quota/quota.tokens.js';
import { ProductFactoryDiskStore } from './product-factory-disk.store.js';
import { ProductFactoryConflictError, ProductFactoryNotFoundError, ProductFactoryValidationError } from './product-factory.errors.js';
import { ARCH, BUILD, DESIGN, EVALUATED_AT, PRD, qaFail, runRequest, script } from './product-factory.fixtures.js';
import { releaseLabel } from './product-factory.labels.js';
import { openFactory } from './product-factory.spec-support.js';

describe('Product factory guards', () => {
  it('stops after three QA failures and still saves when the alert throws', async () => {
    const harness = await openFactory();
    try {
      enqueueLinear(harness.stub);
      for (let cycle = 0; cycle < 3; cycle += 1) {
        harness.stub.enqueue(script(BUILD));
        harness.stub.enqueue(script(qaFail(`ticket-${cycle + 1}`)));
      }
      const blocked = await harness.service.runPipeline(runRequest({ projectId: 'capped' }));
      expect(blocked.status).toBe('escalated-blocked');
      expect(harness.taskRefs.some((ref) => ref.includes(':06_release:'))).toBe(false);
      expect(harness.adapters.every((adapter) => adapter.sent.length === 1)).toBe(true);
      expect(harness.adapters[0]?.sent[0]?.channels).toEqual(BLOCKING_ALERT_CHANNELS);
    } finally {
      await harness.cleanup();
    }
    const adapters = BLOCKING_ALERT_CHANNELS.map((channel) => new InMemoryAlertChannelAdapter(channel));
    const fallback = new InMemoryEmergencyFallbackNotifier();
    const alerts = new AlertDispatcherService(adapters, fallback);
    alerts.dispatchBlocking = async (): Promise<AlertDispatchReport> => {
      throw new Error('down');
    };
    const boom = await openFactory(() => healthyQuotaSnapshots(), alerts);
    try {
      enqueueLinear(boom.stub);
      for (let cycle = 0; cycle < 3; cycle += 1) {
        boom.stub.enqueue(script(BUILD));
        boom.stub.enqueue(script(qaFail(`ticket-${cycle + 1}`)));
      }
      const blocked = await boom.service.runPipeline(runRequest({ projectId: 'alert-down' }));
      expect(blocked.status).toBe('escalated-blocked');
    } finally {
      await boom.cleanup();
    }
  });

  it('pauses on quota fallback and honors abort points', async () => {
    let calls = 0;
    const paused = await openFactory(() => {
      calls += 1;
      return calls >= 3 ? exhausted() : healthyQuotaSnapshots();
    });
    try {
      enqueueLinear(paused.stub);
      const state = await paused.service.runPipeline(runRequest({ projectId: 'quota' }));
      expect(state.status).toBe('paused-quota');
      expect(state.artifacts.map((item) => item.stage)).toEqual(['01_product', '02_architecture']);
      expect(paused.fallback.notices).toHaveLength(1);
      const notice = paused.fallback.notices[0];
      expect(notice?.departmentId).toBe('product-factory');
      expect(Object.prototype.hasOwnProperty.call(notice, 'taskRef')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(notice, 'model')).toBe(false);
    } finally {
      await paused.cleanup();
    }
    const early = new AbortController();
    early.abort();
    const fresh = await openFactory();
    try {
      const aborted = await fresh.service.runPipeline(runRequest({ signal: early.signal }));
      expect(aborted.status).toBe('aborted');
      expect(aborted.stopReason).toBe('Product run aborted.');
      await expect(access(join(fresh.dir, 'queue'))).rejects.toThrow();
    } finally {
      await fresh.cleanup();
    }
    const during = new AbortController();
    const mid = await openFactory(() => {
      during.abort();
      return exhausted();
    });
    try {
      const state = await mid.service.runPipeline(runRequest({ projectId: 'mid', signal: during.signal }));
      expect(state.status).toBe('aborted');
      expect(mid.fallback.notices).toHaveLength(0);
    } finally {
      await mid.cleanup();
    }
    const beforeRelease = new AbortController();
    let releaseCalls = 0;
    const late = await openFactory(() => {
      releaseCalls += 1;
      if (releaseCalls === 6) beforeRelease.abort();
      return healthyQuotaSnapshots();
    });
    try {
      enqueueLinear(late.stub);
      late.stub.enqueue(script(BUILD));
      late.stub.enqueue(script('## Layer 1: Functional\nWorks.\n## Layer 2: UX & Anti-Mediocrity\nClear.\n## Layer 3: Security & Edge Cases\nClosed.\nQA_VERDICT: PASS'));
      const state = await late.service.runPipeline(runRequest({ projectId: 'late', signal: beforeRelease.signal }));
      expect(state.status).toBe('aborted');
      await expect(late.disk.readText(releaseLabel('late'))).rejects.toThrow();
    } finally {
      await late.cleanup();
    }
  });

  it('rejects a reused id, an unsafe id, a symlink root, and orphan reads', async () => {
    const harness = await openFactory();
    try {
      enqueueLinear(harness.stub);
      harness.stub.enqueue(script(BUILD));
      harness.stub.enqueue(script('## Layer 1: Functional\nWorks.\n## Layer 2: UX & Anti-Mediocrity\nClear.\n## Layer 3: Security & Edge Cases\nClosed.\nQA_VERDICT: PASS'));
      harness.stub.enqueue(script('## Release Checklist\nDone.\n## Rollback Plan\nRevert.\n## Launch Decision\nGo.'));
      await harness.service.runPipeline(runRequest({ projectId: 'taken' }));
      await expect(harness.service.runPipeline(runRequest({ projectId: 'taken' }))).rejects.toBeInstanceOf(ProductFactoryConflictError);
      await expect(harness.service.runPipeline(runRequest({ projectId: 'Bad Id' }))).rejects.toBeInstanceOf(ProductFactoryValidationError);
      await mkdir(join(harness.dir, 'orphan1'));
      expect((await harness.service.listRuns()).map((run) => run.projectId)).toEqual(['taken']);
    } finally {
      await harness.cleanup();
    }
    const parent = await mkdtemp(join(tmpdir(), 'jarvis-factory-'));
    const real = join(parent, 'real');
    const link = join(parent, 'link');
    const absent = join(parent, 'absent');
    try {
      await mkdir(real);
      await symlink(real, link, 'junction');
      const linked = new ProductFactoryDiskStore(link);
      const rejected = await capture(() => linked.listProjectIds());
      expect(rejected).toBeInstanceOf(ProductFactoryValidationError);
      if (rejected instanceof Error) expect(rejected.message.includes(link)).toBe(false);
      const store = new ProductFactoryDiskStore(absent);
      await expect(store.readState('missing')).rejects.toBeInstanceOf(ProductFactoryNotFoundError);
      await expect(access(absent)).rejects.toThrow();
      expect(await store.listProjectIds()).toEqual([]);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});

function enqueueLinear(stub: StubAgyExecutor): void {
  stub.enqueue(script(PRD));
  stub.enqueue(script(ARCH));
  stub.enqueue(script(DESIGN));
}

function exhausted(): readonly QuotaSnapshot[] {
  return healthyQuotaSnapshots(EVALUATED_AT).map((snapshot) =>
    snapshot.departmentId === 'product-factory' ? { ...snapshot, limit: 100, used: 100 } : snapshot,
  );
}

async function capture(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return undefined;
  } catch (error: unknown) {
    return error;
  }
}
