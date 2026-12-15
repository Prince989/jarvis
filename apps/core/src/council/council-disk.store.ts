import { readFile, realpath, writeFile } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import { CouncilProtocolError, CouncilValidationError } from './council.errors.js';
import { claimRunDirectory } from './council-disk.claim.js';
import {
  ensureRuntimeRoot,
  openRuntimeRoot,
  outside,
  prepareWritablePath,
  resolveReadablePath,
  seatLabel,
  synthesisLabel,
} from './council-disk.paths.js';
import { assertSafeCouncilId } from './council.ids.js';
import { COUNCIL_RUNTIME_DIR } from './council.tokens.js';

export interface DiskSeatArtifact {
  readonly seatId: string;
  readonly body: string;
  readonly artifactPath: string;
}

@Injectable()
export class CouncilDiskStore {
  constructor(@Inject(COUNCIL_RUNTIME_DIR) private readonly runtimeDir: string) {}

  async claimRunDir(runId: string): Promise<void> {
    assertSafeCouncilId(runId, 'runId');
    await claimRunDirectory(await ensureRuntimeRoot(this.runtimeDir), runId);
  }

  async writeSeatSubmission(runId: string, round: number, seatId: string, content: string): Promise<string> {
    const label = seatLabel(runId, round, seatId);
    await this.writeLabel(label, content);
    return label;
  }

  async readRoundSubmissions(
    runId: string,
    round: number,
    expectedSeatIds: readonly string[],
  ): Promise<readonly DiskSeatArtifact[]> {
    if (expectedSeatIds.length === 0) {
      throw new CouncilProtocolError('Council disk gate has no seats.');
    }
    const seen = new Set<string>();
    const artifacts: DiskSeatArtifact[] = [];
    for (const seatId of expectedSeatIds) {
      if (seen.has(seatId)) {
        throw new CouncilProtocolError(`Duplicate seat in disk gate: ${seatId}.`);
      }
      seen.add(seatId);
      const label = seatLabel(runId, round, seatId);
      artifacts.push({ seatId, artifactPath: label, body: await this.readLabel(label) });
    }
    return artifacts;
  }

  async writeSynthesis(runId: string, round: number, content: string): Promise<string> {
    const label = synthesisLabel(runId, round);
    await this.writeLabel(label, content);
    return label;
  }

  async readSynthesis(runId: string, round: number): Promise<string> {
    return this.readLabel(synthesisLabel(runId, round));
  }

  async writeImplement(runId: string, content: string): Promise<string> {
    assertSafeCouncilId(runId, 'runId');
    const label = `${runId}/IMPLEMENT.md`;
    await this.writeLabel(label, content);
    return label;
  }

  private async prepareForWrite(label: string): Promise<string> {
    return prepareWritablePath(await ensureRuntimeRoot(this.runtimeDir), label);
  }

  private async resolveForRead(label: string): Promise<string> {
    return resolveReadablePath(await openRuntimeRoot(this.runtimeDir, label), label);
  }

  private async writeLabel(label: string, content: string): Promise<void> {
    if (typeof content !== 'string' || content.trim() === '') {
      throw new CouncilProtocolError(`Council artifact is empty: ${label}`);
    }
    const absolute = await this.prepareForWrite(label);
    try {
      await writeFile(absolute, content, 'utf8');
      const written = await realpath(absolute);
      if (outside(await ensureRuntimeRoot(this.runtimeDir), written)) {
        throw new CouncilValidationError(`Invalid council path: ${label}`);
      }
    } catch (error: unknown) {
      if (error instanceof CouncilValidationError || error instanceof CouncilProtocolError) {
        throw error;
      }
      throw new CouncilProtocolError(`Council artifact unwritable: ${label}`);
    }
  }

  private async readLabel(label: string): Promise<string> {
    const absolute = await this.resolveForRead(label);
    try {
      const text = await readFile(absolute, 'utf8');
      if (text.trim() === '') {
        throw new CouncilProtocolError(`Council artifact is empty: ${label}`);
      }
      return text;
    } catch (error: unknown) {
      if (error instanceof CouncilValidationError || error instanceof CouncilProtocolError) {
        throw error;
      }
      throw new CouncilProtocolError(`Council artifact unreadable: ${label}`);
    }
  }
}
