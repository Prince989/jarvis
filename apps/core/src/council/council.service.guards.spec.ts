import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { CouncilProtocolError, CouncilValidationError } from './council.errors.js';
import {
  councilRequest,
  openCouncil,
  script,
  seat,
  snapshots,
  synthesisText,
  type CouncilHarness,
} from './council.spec-support.js';

describe('CouncilService guards', () => {
  it('rejects maxRounds outside 1..3 before disk or execution', async () => {
    const harness = await openCouncil();
    try {
      await expect(harness.service.run(councilRequest({ maxRounds: 4 }), () => snapshots('jarvis', 0))).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      await expect(harness.service.run(councilRequest({ maxRounds: 0 }), () => snapshots('jarvis', 0))).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      expect(harness.prompts).toEqual([]);
      expect(await readdir(harness.dir)).toEqual([]);
    } finally {
      await harness.cleanup();
    }
  });

  it('stops at maxRounds when consensus is never reached', async () => {
    const harness = await openCouncil();
    try {
      const request = councilRequest({ maxRounds: 2, seats: [seat('seat-a'), seat('seat-b')] });
      enqueuePair(harness, synthesisText('NO', ['still open']));
      enqueuePair(harness, synthesisText('NO', ['still open']));
      const result = await harness.service.run(request, () => snapshots('jarvis', 10));
      expect(result.status).toBe('completed');
      expect(result.roundsCompleted).toBe(2);
      expect(harness.prompts).toHaveLength(6);
      expect(await readFile(join(harness.dir, 'run1', 'IMPLEMENT.md'), 'utf8')).toContain('roundsCompleted: 2');
    } finally {
      await harness.cleanup();
    }
  });

  it('refuses IMPLEMENT.md when falsifiers are missing', async () => {
    const harness = await openCouncil();
    try {
      harness.stub.enqueue(script('seat-text'));
      harness.stub.enqueue(script('other-text'));
      harness.stub.enqueue(script('CONSENSUS: YES\n## Falsifiers\n'));
      await expect(
        harness.service.run(councilRequest({ maxRounds: 1, seats: [seat('seat-a'), seat('seat-b')] }), () =>
          snapshots('jarvis', 10),
        ),
      ).rejects.toBeInstanceOf(CouncilProtocolError);
      await expect(readFile(join(harness.dir, 'run1', 'IMPLEMENT.md'), 'utf8')).rejects.toThrow();
      await expect(readFile(join(harness.dir, 'run1', 'round-1', 'synthesis.md'), 'utf8')).rejects.toThrow();
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects a shiadata model lock before disk or execution', async () => {
    const harness = await openCouncil();
    try {
      const seats = [seat('seat-a', 'hydrogen-high'), seat('seat-b', 'argon')];
      await expect(
        harness.service.run(councilRequest({ departmentId: 'shiadata', seats, synthesizerModel: 'hydrogen-high' }), () =>
          snapshots('shiadata', 0),
        ),
      ).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
      await expect(
        harness.service.run(
          councilRequest({
            departmentId: 'shiadata',
            seats: [seat('seat-a', 'hydrogen-high'), seat('seat-b', 'hydrogen-high')],
            synthesizerModel: 'flash',
          }),
          () => snapshots('shiadata', 0),
        ),
      ).rejects.toBeInstanceOf(ShiadataPolicyViolationError);
      expect(harness.prompts).toEqual([]);
      expect(await readdir(harness.dir)).toEqual([]);
    } finally {
      await harness.cleanup();
    }
  });

  it('pauses jarvis at 100% and notifies fallback without running the next seat', async () => {
    const harness = await openCouncil();
    try {
      harness.stub.enqueue(script('ALPHA_ONLY_OUTPUT'));
      harness.stub.enqueue(script('should-not-run'));
      let calls = 0;
      const result = await harness.service.run(councilRequest({ seats: [seat('seat-a'), seat('seat-b')] }), () => {
        calls += 1;
        return snapshots('jarvis', calls === 1 ? 0 : 100);
      });
      expect(result.status).toBe('paused-quota');
      expect(result.roundsCompleted).toBe(0);
      expect(harness.prompts).toHaveLength(1);
      expect(await readFile(join(harness.dir, 'run1', 'round-1', 'seat-seat-a.md'), 'utf8')).toBe('ALPHA_ONLY_OUTPUT');
      expect(harness.fallback.notices).toHaveLength(1);
      expect(harness.fallback.notices[0]?.departmentId).toBe('jarvis');
      expect('taskRef' in (harness.fallback.notices[0] ?? {})).toBe(false);
      expect('model' in (harness.fallback.notices[0] ?? {})).toBe(false);
      for (const adapter of harness.adapters) {
        expect(adapter.sent).toHaveLength(1);
      }
    } finally {
      await harness.cleanup();
    }
  });

  it('pauses shiadata at 100% without calling fallback', async () => {
    const harness = await openCouncil();
    try {
      harness.stub.enqueue(script('ALPHA_ONLY_OUTPUT'));
      let calls = 0;
      const result = await harness.service.run(
        councilRequest({
          departmentId: 'shiadata',
          synthesizerModel: 'hydrogen-high',
          seats: [seat('seat-a', 'hydrogen-high'), seat('seat-b', 'hydrogen-high')],
        }),
        () => {
          calls += 1;
          return snapshots('shiadata', calls === 1 ? 0 : 100);
        },
      );
      expect(result.status).toBe('paused-quota');
      expect(await readFile(join(harness.dir, 'run1', 'round-1', 'seat-seat-a.md'), 'utf8')).toBe('ALPHA_ONLY_OUTPUT');
      expect(harness.prompts).toHaveLength(1);
      expect(harness.fallback.notices).toEqual([]);
      for (const adapter of harness.adapters) {
        expect(adapter.sent).toEqual([]);
      }
    } finally {
      await harness.cleanup();
    }
  });

  it('rejects unsafe runId and seatId before touching disk', async () => {
    const harness = await openCouncil();
    try {
      await expect(harness.service.run(councilRequest({ runId: '../evil' }), () => snapshots('jarvis', 0))).rejects.toBeInstanceOf(
        CouncilValidationError,
      );
      await expect(
        harness.service.run(councilRequest({ seats: [seat('a/b'), seat('seat-b')] }), () => snapshots('jarvis', 0)),
      ).rejects.toBeInstanceOf(CouncilValidationError);
      expect(harness.prompts).toEqual([]);
      expect(await readdir(harness.dir)).toEqual([]);
    } finally {
      await harness.cleanup();
    }
  });

  it('returns aborted when the signal fires after the first seat', async () => {
    const harness = await openCouncil();
    const controller = new AbortController();
    harness.stub.enqueue(script('ALPHA_ONLY_OUTPUT'));
    let calls = 0;
    try {
      const result = await harness.service.run(
        councilRequest({ seats: [seat('seat-a'), seat('seat-b')], signal: controller.signal }),
        () => {
          calls += 1;
          if (calls === 2) {
            controller.abort();
          }
          return snapshots('jarvis', 10);
        },
      );
      expect(result.status).toBe('aborted');
      expect(result.roundsCompleted).toBe(0);
      expect(harness.prompts).toHaveLength(1);
      expect(await readFile(join(harness.dir, 'run1', 'round-1', 'seat-seat-a.md'), 'utf8')).toBe('ALPHA_ONLY_OUTPUT');
    } finally {
      await harness.cleanup();
    }
  });
});

function enqueuePair(harness: CouncilHarness, synthesis: string): void {
  harness.stub.enqueue(script('left'));
  harness.stub.enqueue(script('right'));
  harness.stub.enqueue(script(synthesis));
}
