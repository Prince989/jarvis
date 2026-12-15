import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { AgyStreamEvent, DepartmentId } from '@jarvis/shared';
import { describe, expect, it } from 'vitest';
import { CouncilDiskStore } from './council-disk.store.js';
import { CouncilExecutionError } from './council.errors.js';
import {
  councilRequest,
  openCouncil,
  script,
  seat,
  snapshots,
  synthesisText,
  type CouncilHarness,
} from './council.spec-support.js';

describe('CouncilService lifecycle', () => {
  it('pauses shiadata at 90% before synthesis and again in round 2', async () => {
    const beforeSynthesis = await openCouncil();
    try {
      beforeSynthesis.stub.enqueue(script('seat-a'));
      beforeSynthesis.stub.enqueue(script('seat-b'));
      let calls = 0;
      const paused = await beforeSynthesis.service.run(shiadataRequest(), () => {
        calls += 1;
        return snapshots('shiadata', calls >= 3 ? 90 : 0);
      });
      expect(paused.status).toBe('paused-quota');
      expect(beforeSynthesis.prompts).toHaveLength(2);
      expect(beforeSynthesis.fallback.notices).toEqual([]);
      await expect(readFile(join(beforeSynthesis.dir, 'run1', 'round-1', 'synthesis.md'), 'utf8')).rejects.toThrow();
    } finally {
      await beforeSynthesis.cleanup();
    }
    const roundTwo = await openCouncil();
    try {
      enqueuePair(roundTwo, synthesisText('NO', ['still open']));
      let calls = 0;
      const paused = await roundTwo.service.run(shiadataRequest(), () => {
        calls += 1;
        return snapshots('shiadata', calls >= 4 ? 90 : 0);
      });
      expect(paused.status).toBe('paused-quota');
      expect(paused.roundsCompleted).toBe(1);
      expect(roundTwo.prompts).toHaveLength(3);
      expect(roundTwo.fallback.notices).toEqual([]);
    } finally {
      await roundTwo.cleanup();
    }
  });

  it('pauses product-factory at 90% and notifies fallback at 100%', async () => {
    await expectPause('product-factory', 90, false);
    await expectPause('product-factory', 100, true);
  });

  it('propagates quota lookup failures and skips fallback when abort wins', async () => {
    const thrown = await openCouncil();
    try {
      await expect(
        thrown.service.run(councilRequest(), () => {
          throw new Error('quota down');
        }),
      ).rejects.toThrow('quota down');
      expect(thrown.prompts).toEqual([]);
    } finally {
      await thrown.cleanup();
    }
    const aborted = await openCouncil();
    const controller = new AbortController();
    try {
      const result = await aborted.service.run(
        councilRequest({ signal: controller.signal, seats: [seat('seat-a'), seat('seat-b')] }),
        () => {
          controller.abort();
          return snapshots('jarvis', 100);
        },
      );
      expect(result.status).toBe('aborted');
      expect(aborted.prompts).toEqual([]);
      expect(aborted.fallback.notices).toEqual([]);
      for (const adapter of aborted.adapters) {
        expect(adapter.sent).toEqual([]);
      }
    } finally {
      await aborted.cleanup();
    }
  });

  it('reports executor failures and treats an aborted stream rejection as aborted', async () => {
    const failures: readonly AgyStreamEvent[][] = [
      [{ kind: 'end', exitCode: 2 }],
      [{ kind: 'error', message: 'boom' }],
      [{ kind: 'data', data: 'partial' }],
      [],
    ];
    for (const events of failures) {
      const harness = await openCouncil();
      try {
        harness.stub.enqueue(events);
        await expect(
          harness.service.run(councilRequest({ seats: [seat('seat-a'), seat('seat-b')] }), () => snapshots('jarvis', 0)),
        ).rejects.toBeInstanceOf(CouncilExecutionError);
      } finally {
        await harness.cleanup();
      }
    }
    const controller = new AbortController();
    const harness = await openCouncil(undefined, async function* () {
      controller.abort();
      throw new Error('stream broke');
    });
    try {
      const result = await harness.service.run(
        councilRequest({ signal: controller.signal, seats: [seat('seat-a'), seat('seat-b')] }),
        () => snapshots('jarvis', 0),
      );
      expect(result.status).toBe('aborted');
    } finally {
      await harness.cleanup();
    }
  });

  it('does not claim a run directory when the signal is already aborted', async () => {
    const harness = await openCouncil();
    const controller = new AbortController();
    controller.abort();
    try {
      const result = await harness.service.run(
        councilRequest({ signal: controller.signal, seats: [seat('seat-a'), seat('seat-b')] }),
        () => snapshots('jarvis', 0),
      );
      expect(result.status).toBe('aborted');
      expect(harness.prompts).toEqual([]);
      expect(await readdir(harness.dir)).toEqual([]);
    } finally {
      await harness.cleanup();
    }
  });

  it('skips IMPLEMENT.md when the signal aborts before finish', async () => {
    const controller = new AbortController();
    const harness = await openCouncil(
      (dir) =>
        new (class extends CouncilDiskStore {
          override async writeSynthesis(runId: string, round: number, content: string): Promise<string> {
            const label = await super.writeSynthesis(runId, round, content);
            controller.abort();
            return label;
          }
        })(dir),
    );
    try {
      harness.stub.enqueue(script('left'));
      harness.stub.enqueue(script('right'));
      harness.stub.enqueue(script(synthesisText('YES', ['final falsifier'])));
      const result = await harness.service.run(
        councilRequest({ maxRounds: 1, seats: [seat('seat-a'), seat('seat-b')], signal: controller.signal }),
        () => snapshots('jarvis', 0),
      );
      expect(result.status).toBe('aborted');
      await expect(readFile(join(harness.dir, 'run1', 'IMPLEMENT.md'), 'utf8')).rejects.toThrow();
      expect(await readFile(join(harness.dir, 'run1', 'round-1', 'synthesis.md'), 'utf8')).toContain('final falsifier');
    } finally {
      await harness.cleanup();
    }
  });
});

function shiadataRequest() {
  return councilRequest({
    departmentId: 'shiadata',
    synthesizerModel: 'hydrogen-high',
    seats: [seat('seat-a', 'hydrogen-high'), seat('seat-b', 'hydrogen-high')],
  });
}

function enqueuePair(harness: CouncilHarness, synthesis: string): void {
  harness.stub.enqueue(script('left'));
  harness.stub.enqueue(script('right'));
  harness.stub.enqueue(script(synthesis));
}

async function expectPause(departmentId: DepartmentId, percent: number, notify: boolean): Promise<void> {
  const harness = await openCouncil();
  try {
    const result = await harness.service.run(
      councilRequest({ departmentId, seats: [seat('seat-a'), seat('seat-b')] }),
      () => snapshots(departmentId, percent),
    );
    expect(result.status).toBe('paused-quota');
    expect(harness.prompts).toEqual([]);
    expect(harness.fallback.notices).toHaveLength(notify ? 1 : 0);
  } finally {
    await harness.cleanup();
  }
}
