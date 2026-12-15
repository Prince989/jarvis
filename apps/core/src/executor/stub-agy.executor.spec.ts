import type { AgyRunRequest, AgyStreamEvent, ModelTier } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { StubAgyExecutor } from './stub-agy.executor.js';

describe('StubAgyExecutor', () => {
  it('plays a scripted stream and then the default stub', async () => {
    const executor = new StubAgyExecutor();
    executor.enqueue([
      { kind: 'data', data: 'alpha' },
      { kind: 'end', exitCode: 0 },
    ]);
    const request: AgyRunRequest = {
      departmentId: 'jarvis',
      model: 'argon',
      taskRef: 'task-1',
      prompt: 'PROMPT_BODY_SHOULD_NOT_ECHO',
    };
    expect(await collect(executor.run(request))).toEqual([
      { kind: 'data', data: 'alpha' },
      { kind: 'end', exitCode: 0 },
    ]);
    expect(await collect(executor.run(request))).toEqual([
      { kind: 'data', data: 'stub:jarvis:argon:task-1' },
      { kind: 'end', exitCode: 0 },
    ]);
  });

  it('emits an error when the signal is already aborted', async () => {
    const executor = new StubAgyExecutor();
    const controller = new AbortController();
    controller.abort();
    const events = await collect(
      executor.run({
        departmentId: 'product-factory',
        model: 'flash',
        prompt: 'do the task', taskRef: 'task-2',
        signal: controller.signal,
      }),
    );
    expect(events).toEqual([{ kind: 'error', message: 'This operation was aborted' }]);
  });

  it('stops mid-stream when the signal aborts', async () => {
    const executor = new StubAgyExecutor();
    const controller = new AbortController();
    executor.enqueue([
      { kind: 'data', data: 'one' },
      { kind: 'data', data: 'two' },
      { kind: 'end', exitCode: 0 },
    ]);
    const iterator = executor
      .run({
        departmentId: 'jarvis',
        model: 'argon',
        prompt: 'do the task', taskRef: 'task-3',
        signal: controller.signal,
      })
      [Symbol.asyncIterator]();
    expect(await iterator.next()).toEqual({ value: { kind: 'data', data: 'one' }, done: false });
    controller.abort('stopped');
    expect(await iterator.next()).toEqual({ value: { kind: 'error', message: 'stopped' }, done: false });
    expect((await iterator.next()).done).toBe(true);
  });

  it('rejects a shiadata model other than hydrogen-high', async () => {
    const executor = new StubAgyExecutor();
    const models: readonly ModelTier[] = ['argon', 'flash', 'free-tier-hydrogen'];
    for (const model of models) {
      await expect(
        collect(executor.run({ departmentId: 'shiadata', model, prompt: 'do the task', taskRef: 'sensitive' })),
      ).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
    }
    const events = await collect(
      executor.run({ departmentId: 'shiadata', model: 'hydrogen-high', prompt: 'do the task', taskRef: 'sensitive' }),
    );
    expect(events[0]).toEqual({ kind: 'data', data: 'stub:shiadata:hydrogen-high:sensitive' });
    expect(events[1]).toEqual({ kind: 'end', exitCode: 0 });
  });

  it('does not consume a script for an aborted or rejected request', async () => {
    const executor = new StubAgyExecutor();
    const script: AgyStreamEvent[] = [
      { kind: 'data', data: 'kept' },
      { kind: 'end', exitCode: 0 },
    ];
    executor.enqueue(script);
    const controller = new AbortController();
    controller.abort();
    expect(
      await collect(
        executor.run({ departmentId: 'jarvis', model: 'argon', prompt: 'do the task', taskRef: 'task', signal: controller.signal }),
      ),
    ).toEqual([{ kind: 'error', message: 'This operation was aborted' }]);
    await expect(
      collect(executor.run({ departmentId: 'shiadata', model: 'flash', prompt: 'do the task', taskRef: 'task' })),
    ).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
    script[0] = { kind: 'data', data: 'mutated' };
    expect(await collect(executor.run({ departmentId: 'jarvis', model: 'argon', prompt: 'do the task', taskRef: 'task' }))).toEqual([
      { kind: 'data', data: 'kept' },
      { kind: 'end', exitCode: 0 },
    ]);
  });

  it('preserves Error and DOMException abort messages', async () => {
    const executor = new StubAgyExecutor();
    const errorSignal = new AbortController();
    errorSignal.abort(new Error('disk full'));
    expect(
      await collect(executor.run({ departmentId: 'jarvis', model: 'argon', prompt: 'do the task', taskRef: 'task', signal: errorSignal.signal })),
    ).toEqual([{ kind: 'error', message: 'disk full' }]);
    const domSignal = new AbortController();
    domSignal.abort(new DOMException('dom stop', 'AbortError'));
    expect(
      await collect(executor.run({ departmentId: 'jarvis', model: 'argon', prompt: 'do the task', taskRef: 'task', signal: domSignal.signal })),
    ).toEqual([{ kind: 'error', message: 'dom stop' }]);
  });

  it('rejects a forged department and free-tier-hydrogen before taking a script', async () => {
    const executor = new StubAgyExecutor();
    executor.enqueue([
      { kind: 'data', data: 'kept' },
      { kind: 'end', exitCode: 0 },
    ]);
    const departmentId: unknown = 'nope';
    // Forged department: the executor must reject ids outside DepartmentId.
    await expect(
      collect(executor.run({ departmentId: departmentId as 'jarvis', model: 'argon', prompt: 'do the task', taskRef: 'task' })),
    ).rejects.toThrow(/Invalid department/);
    await expect(
      collect(executor.run({ departmentId: 'jarvis', model: 'free-tier-hydrogen', prompt: 'do the task', taskRef: 'task' })),
    ).rejects.toThrow(/Invalid execution model/);
    expect(await collect(executor.run({ departmentId: 'jarvis', model: 'argon', prompt: 'do the task', taskRef: 'task' }))).toEqual([
      { kind: 'data', data: 'kept' },
      { kind: 'end', exitCode: 0 },
    ]);
  });

  it('rejects an empty prompt before consuming a script', async () => {
    const executor = new StubAgyExecutor();
    executor.enqueue([
      { kind: 'data', data: 'kept' },
      { kind: 'end', exitCode: 0 },
    ]);
    await expect(
      collect(executor.run({ departmentId: 'jarvis', model: 'argon', taskRef: 'task', prompt: '   ' })),
    ).rejects.toThrow(/prompt/);
    expect(await collect(executor.run({ departmentId: 'jarvis', model: 'argon', taskRef: 'task', prompt: 'do the task' }))).toEqual([
      { kind: 'data', data: 'kept' },
      { kind: 'end', exitCode: 0 },
    ]);
  });
});

async function collect(events: AsyncIterable<AgyStreamEvent>): Promise<AgyStreamEvent[]> {
  const found: AgyStreamEvent[] = [];
  for await (const event of events) {
    found.push(event);
  }
  return found;
}
