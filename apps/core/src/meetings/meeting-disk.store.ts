import { readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { MeetingSessionView } from '@jarvis/shared';
import { claimSessionDirectory } from './meeting-disk.claim.js';
import {
  ensureRuntimeRoot,
  hasCode,
  openRuntimeRoot,
  outside,
  prepareWritablePath,
  resolveReadablePath,
} from './meeting-disk.paths.js';
import { MeetingNotFoundError, MeetingProtocolError, MeetingValidationError } from './meeting.errors.js';
import { assertSafeMeetingId } from './meeting.ids.js';
import { parseSessionJson } from './meeting.session.js';
import { MEETING_RUNTIME_DIR } from './meeting.tokens.js';

export interface DiskSeatReply {
  readonly seatId: string;
  readonly body: string;
  readonly artifactPath: string;
}

@Injectable()
export class MeetingDiskStore {
  constructor(@Inject(MEETING_RUNTIME_DIR) private readonly runtimeDir: string) {}

  async claimSession(sessionId: string): Promise<void> {
    assertSafeMeetingId(sessionId, 'sessionId');
    await claimSessionDirectory(await ensureRuntimeRoot(this.runtimeDir), sessionId);
  }

  async writeSession(session: MeetingSessionView): Promise<void> {
    await this.writeLabel(sessionLabel(session.sessionId), `${JSON.stringify(session, null, 2)}\n`);
  }

  async readSession(sessionId: string): Promise<MeetingSessionView> {
    try {
      return parseSessionJson(await this.readLabel(sessionLabel(sessionId)));
    } catch (error: unknown) {
      if (error instanceof MeetingProtocolError && error.message.includes('missing')) {
        throw new MeetingNotFoundError(`Meeting session not found: ${sessionId}.`);
      }
      throw error;
    }
  }

  async listSessionIds(): Promise<readonly string[]> {
    try {
      const root = await openRuntimeRoot(this.runtimeDir, 'sessions');
      const entries = await readdir(root, { withFileTypes: true });
      return entries
        .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
        .map((entry) => entry.name)
        .filter((name) => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(name))
        .sort();
    } catch (error: unknown) {
      if (error instanceof MeetingProtocolError && error.message.includes('missing')) {
        return [];
      }
      if (error instanceof MeetingValidationError || error instanceof MeetingProtocolError) {
        throw error;
      }
      if (hasCode(error, 'ENOENT')) return [];
      throw new MeetingProtocolError('Meeting sessions are unreadable.');
    }
  }

  async writeOpening(sessionId: string, turn: number, content: string): Promise<string> {
    const label = openingLabel(sessionId, turn);
    await this.writeLabel(label, content);
    return label;
  }

  async writeSeatReply(sessionId: string, turn: number, seatId: string, content: string): Promise<string> {
    const label = seatLabel(sessionId, turn, seatId);
    await this.writeLabel(label, content);
    return label;
  }

  async readTurnSeatReplies(
    sessionId: string,
    turn: number,
    expectedSeatIds: readonly string[],
  ): Promise<readonly DiskSeatReply[]> {
    if (expectedSeatIds.length === 0) {
      throw new MeetingProtocolError('Meeting disk gate has no seats.');
    }
    const seen = new Set<string>();
    const replies: DiskSeatReply[] = [];
    for (const seatId of expectedSeatIds) {
      if (seen.has(seatId)) {
        throw new MeetingProtocolError(`Duplicate seat in disk gate: ${seatId}.`);
      }
      seen.add(seatId);
      const label = seatLabel(sessionId, turn, seatId);
      replies.push({ seatId, artifactPath: label, body: await this.readLabel(label) });
    }
    return replies;
  }

  async writeChairSynthesis(sessionId: string, turn: number, content: string): Promise<string> {
    const label = chairLabel(sessionId, turn);
    await this.writeLabel(label, content);
    return label;
  }

  async readChairSynthesis(sessionId: string, turn: number): Promise<string> {
    return this.readLabel(chairLabel(sessionId, turn));
  }

  async writeImplement(sessionId: string, content: string): Promise<string> {
    assertSafeMeetingId(sessionId, 'sessionId');
    const label = `${sessionId}/IMPLEMENT.md`;
    await this.writeLabel(label, content);
    return label;
  }

  private async writeLabel(label: string, content: string): Promise<void> {
    if (typeof content !== 'string' || content.trim() === '') {
      throw new MeetingProtocolError(`Meeting artifact is empty: ${label}`);
    }
    const absolute = await prepareWritablePath(await ensureRuntimeRoot(this.runtimeDir), label);
    try {
      await writeFile(absolute, content, 'utf8');
      const written = await realpath(absolute);
      if (outside(await ensureRuntimeRoot(this.runtimeDir), written)) {
        throw new MeetingValidationError(`Invalid meeting path: ${label}`);
      }
    } catch (error: unknown) {
      if (error instanceof MeetingValidationError || error instanceof MeetingProtocolError) throw error;
      throw new MeetingProtocolError(`Meeting artifact unwritable: ${label}`);
    }
  }

  private async readLabel(label: string): Promise<string> {
    const absolute = await resolveReadablePath(await openRuntimeRoot(this.runtimeDir, label), label);
    try {
      const text = await readFile(absolute, 'utf8');
      if (text.trim() === '') {
        throw new MeetingProtocolError(`Meeting artifact is empty: ${label}`);
      }
      return text;
    } catch (error: unknown) {
      if (error instanceof MeetingValidationError || error instanceof MeetingProtocolError) throw error;
      throw new MeetingProtocolError(`Meeting artifact unreadable: ${label}`);
    }
  }
}

function sessionLabel(sessionId: string): string {
  assertSafeMeetingId(sessionId, 'sessionId');
  return `${sessionId}/session.json`;
}

function openingLabel(sessionId: string, turn: number): string {
  assertSafeMeetingId(sessionId, 'sessionId');
  assertTurn(turn);
  return `${sessionId}/turn-${turn}/opening.md`;
}

function seatLabel(sessionId: string, turn: number, seatId: string): string {
  assertSafeMeetingId(sessionId, 'sessionId');
  assertSafeMeetingId(seatId, 'seatId');
  assertTurn(turn);
  return `${sessionId}/turn-${turn}/seat-${seatId}.md`;
}

function chairLabel(sessionId: string, turn: number): string {
  assertSafeMeetingId(sessionId, 'sessionId');
  assertTurn(turn);
  return `${sessionId}/turn-${turn}/chair-synthesis.md`;
}

function assertTurn(turn: number): void {
  if (!Number.isInteger(turn) || turn < 1) {
    throw new MeetingValidationError('Invalid meeting turn.');
  }
}
