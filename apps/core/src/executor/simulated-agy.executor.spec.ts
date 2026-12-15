import type { AgyRunRequest, AgyStreamEvent } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { SimulatedAgyExecutor } from './simulated-agy.executor.js';

describe('SimulatedAgyExecutor', () => {
  it('rejects a downgraded shiadata model', async () => {
    const executor = new SimulatedAgyExecutor();
    await expect(collect(executor.run(request({ departmentId: 'shiadata', model: 'argon' })))).rejects.toBeInstanceOf(
      ShiadataPolicyViolationError,
    );
  });

  it('wakes immediately when the signal aborts during a chunk sleep', async () => {
    const executor = new SimulatedAgyExecutor();
    const controller = new AbortController();
    const iterator = executor.run(request({ signal: controller.signal }))[Symbol.asyncIterator]();
    const pending = iterator.next();
    const started = Date.now();
    controller.abort();
    const first = await pending;
    expect(Date.now() - started).toBeLessThan(20);
    expect(first.value).toMatchObject({ kind: 'error' });
    expect((await iterator.next()).done).toBe(true);
  });

  it('stops when the signal aborts between chunks', async () => {
    const executor = new SimulatedAgyExecutor();
    const controller = new AbortController();
    const events: AgyStreamEvent[] = [];
    for await (const event of executor.run(request({ taskRef: 'meeting:meet1:t1:seat-a', signal: controller.signal }))) {
      events.push(event);
      controller.abort();
    }
    expect(events.some((event) => event.kind === 'error')).toBe(true);
    expect(events.some((event) => event.kind === 'end')).toBe(false);
  });

  it('streams a seat critique and a chair synthesis', async () => {
    const executor = new SimulatedAgyExecutor();
    const seat = await text(executor, 'meeting:meet1:t1:seat-a', 'Review the queue.');
    expect(seat).toContain('### Position');
    expect(seat).toContain('seat-a');
    expect(seat).toContain('### Concrete Alternative');
    const first = await text(executor, 'meeting:meet1:t1:chair', 'Mode: jarvis-cross-team');
    expect(first).toContain('CONSENSUS: NO');
    expect(first).toContain('## Falsifiers');
    expect(first).toContain('## Team Briefings');
    expect(first).toContain('## Questions for Founder');
    expect(first.includes('## Blocking Escalations')).toBe(false);
    const second = await text(executor, 'meeting:meet1:t2:chair', 'Continue.');
    expect(second).toContain('CONSENSUS: YES');
    const capped = await text(executor, 'meeting:meet1:t1:chair', 'maxRounds: 1');
    expect(capped).toContain('CONSENSUS: YES');
    const escalated = await text(executor, 'meeting:meet1:t1:chair', 'Please [ESCALATE] this blocker.');
    expect(escalated).toContain('## Blocking Escalations');
  });
});

async function text(executor: SimulatedAgyExecutor, taskRef: string, prompt: string): Promise<string> {
  const parts: string[] = [];
  for (const event of await collect(executor.run(request({ taskRef, prompt })))) {
    if (event.kind === 'data') parts.push(event.data);
    if (event.kind === 'end') expect(event.exitCode).toBe(0);
  }
  return parts.join('');
}

function request(overrides: Partial<AgyRunRequest>): AgyRunRequest {
  return {
    departmentId: 'jarvis',
    model: 'argon',
    taskRef: 'meeting:meet1:t1:seat-a',
    prompt: 'A real prompt.',
    ...overrides,
  };
}

async function collect(stream: AsyncIterable<AgyStreamEvent>): Promise<readonly AgyStreamEvent[]> {
  const events: AgyStreamEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}
