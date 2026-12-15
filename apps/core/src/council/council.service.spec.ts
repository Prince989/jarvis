import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CouncilDiskStore, type DiskSeatArtifact } from './council-disk.store.js';
import {
  councilRequest,
  openCouncil,
  script,
  snapshots,
  synthesisText,
  type CouncilHarness,
} from './council.spec-support.js';

const ALPHA = 'ALPHA_ONLY_OUTPUT';
const BETA = 'BETA_ONLY_OUTPUT';
const GAMMA = 'GAMMA_ONLY_OUTPUT';

describe('CouncilService', () => {
  it('writes blind seats, synthesis, and IMPLEMENT.md', async () => {
    const harness = await openCouncil();
    try {
      enqueueRound(harness, [ALPHA, BETA, GAMMA], synthesisText('YES', ['A counterexample lands.']));
      const result = await harness.service.run(councilRequest(), () => snapshots('jarvis', 10));
      expect(result.status).toBe('completed');
      expect(result.roundsCompleted).toBe(1);
      expect(result.implementPath).toBe('run1/IMPLEMENT.md');
      expect(await readFile(join(harness.dir, 'run1', 'round-1', 'seat-seat-a.md'), 'utf8')).toBe(ALPHA);
      expect(await readFile(join(harness.dir, 'run1', 'IMPLEMENT.md'), 'utf8')).toContain('A counterexample lands.');
      expect(await readFile(join(harness.dir, 'run1', 'IMPLEMENT.md'), 'utf8')).toContain('run1/round-1/seat-seat-a.md');
      expect(harness.prompts[3]).toContain(ALPHA);
      expect(harness.prompts[3]).toContain(BETA);
      expect(harness.prompts[3]).toContain(GAMMA);
      expect(harness.taskRefs[0]).toBe('council:run1:r1:seat-a');
      expect(harness.taskRefs[3]).toBe('council:run1:r1:synthesis');
      expect(harness.prompts[0]).toContain('directive-seat-a');
      expect(harness.prompts[0]).not.toBe(harness.taskRefs[0]);
    } finally {
      await harness.cleanup();
    }
  });

  it('keeps later seat prompts blind to earlier seat output', async () => {
    const harness = await openCouncil();
    try {
      enqueueRound(harness, [ALPHA, BETA, GAMMA], synthesisText('YES', ['A counterexample lands.']));
      await harness.service.run(councilRequest(), () => snapshots('jarvis', 10));
      expect(harness.prompts[1]?.includes(ALPHA)).toBe(false);
      expect(harness.prompts[2]?.includes(ALPHA)).toBe(false);
      expect(harness.prompts[2]?.includes(BETA)).toBe(false);
    } finally {
      await harness.cleanup();
    }
  });

  it('stops at consensus on round 2 and feeds disk synthesis into that round', async () => {
    const harness = await openCouncil(
      (dir) =>
        new (class extends CouncilDiskStore {
          override async readSynthesis(runId: string, round: number): Promise<string> {
            return `${await super.readSynthesis(runId, round)}\nDISK_READ_MARKER`;
          }
        })(dir),
    );
    try {
      enqueueRound(harness, [ALPHA, BETA, GAMMA], synthesisText('NO', ['not yet'], 'PRIOR_SYNTHESIS_MARKER'));
      enqueueRound(harness, ['round-two-a', 'round-two-b', 'round-two-c'], synthesisText('YES', ['final falsifier']));
      const result = await harness.service.run(councilRequest({ maxRounds: 3 }), () => snapshots('jarvis', 10));
      expect(result.status).toBe('completed');
      expect(result.roundsCompleted).toBe(2);
      expect(harness.prompts).toHaveLength(8);
      expect(harness.prompts[4]).toContain('DISK_READ_MARKER');
      expect(harness.prompts[4]).toContain('PRIOR_SYNTHESIS_MARKER');
      expect(harness.prompts[4]?.includes(ALPHA)).toBe(false);
      expect(harness.prompts[5]?.includes(ALPHA)).toBe(false);
      expect(harness.prompts[6]?.includes(ALPHA)).toBe(false);
      expect(harness.taskRefs[4]).toBe('council:run1:r2:seat-a');
    } finally {
      await harness.cleanup();
    }
  });

  it('reads seat bodies from disk into the synthesizer prompt', async () => {
    const harness = await openCouncil(
      (dir) =>
        new (class extends CouncilDiskStore {
          override async readRoundSubmissions(
            runId: string,
            round: number,
            expectedSeatIds: readonly string[],
          ): Promise<readonly DiskSeatArtifact[]> {
            const artifacts = await super.readRoundSubmissions(runId, round, expectedSeatIds);
            return artifacts.map((artifact) => ({ ...artifact, body: `${artifact.body}\nDISK_BODY_MARKER` }));
          }
        })(dir),
    );
    try {
      enqueueRound(harness, [ALPHA, BETA, GAMMA], synthesisText('YES', ['A counterexample lands.']));
      await harness.service.run(councilRequest(), () => snapshots('jarvis', 10));
      expect(harness.prompts[0]).not.toContain('DISK_BODY_MARKER');
      expect(harness.prompts[3]).toContain('DISK_BODY_MARKER');
      expect(harness.prompts[3]).toContain(ALPHA);
      expect(harness.taskRefs[3]).toBe('council:run1:r1:synthesis');
      expect(harness.prompts[3]).not.toBe(harness.taskRefs[3]);
    } finally {
      await harness.cleanup();
    }
  });
});

function enqueueRound(harness: CouncilHarness, seats: readonly string[], synthesis: string): void {
  for (const body of seats) {
    harness.stub.enqueue(script(body));
  }
  harness.stub.enqueue(script(synthesis));
}
