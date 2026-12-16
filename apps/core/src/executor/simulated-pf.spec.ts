import { BLOCKING_ALERT_CHANNELS } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { SimulatedAgyExecutor } from './simulated-agy.executor.js';
import { runRequest } from '../product-factory/product-factory.fixtures.js';
import { openFactory } from '../product-factory/product-factory.spec-support.js';

describe('simulated product factory', () => {
  it('releases a full run, repairs one QA failure, and blocks three failures', async () => {
    const released = await runSim('Ship one honest workflow.');
    expect(released.status).toBe('released');
    const repaired = await runSim('Ship one honest workflow. [QA_FAIL_ONCE]');
    expect(repaired.status).toBe('released');
    expect(repaired.qaCycles.map((cycle) => cycle.verdict)).toEqual(['FAIL', 'PASS']);
    const blocked = await openFactory(undefined, undefined, { executor: new SimulatedAgyExecutor() });
    try {
      const state = await blocked.service.runPipeline(runRequest({ projectId: 'blocked', ideaBrief: 'Hold the bar. [QA_FAIL_ALL]' }));
      expect(state.status).toBe('escalated-blocked');
      expect(blocked.adapters.every((adapter) => adapter.sent.length === 1)).toBe(true);
      expect(blocked.adapters[0]?.sent[0]?.channels).toEqual(BLOCKING_ALERT_CHANNELS);
    } finally {
      await blocked.cleanup();
    }
  }, 20000);
});

async function runSim(ideaBrief: string): Promise<{ status: string; qaCycles: readonly { verdict: string }[] }> {
  const harness = await openFactory(undefined, undefined, { executor: new SimulatedAgyExecutor() });
  try {
    return await harness.service.runPipeline(runRequest({ projectId: ideaBrief.includes('ONCE') ? 'once' : 'ship', ideaBrief }));
  } finally {
    await harness.cleanup();
  }
}
