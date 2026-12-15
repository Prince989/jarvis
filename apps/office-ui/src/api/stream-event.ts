import type { MeetingStreamEvent } from '@jarvis/shared';
import { isRecord } from './read-fields.js';

export function parseMeetingStreamEvent(raw: string): MeetingStreamEvent | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed) || typeof parsed.kind !== 'string') return undefined;
  if (typeof parsed.sessionId !== 'string' || typeof parsed.timestamp !== 'string') return undefined;
  const base = { sessionId: parsed.sessionId, timestamp: parsed.timestamp };
  return eventFrom(parsed.kind, base, parsed);
}

function eventFrom(
  kind: string,
  base: { readonly sessionId: string; readonly timestamp: string },
  record: Record<string, unknown>,
): MeetingStreamEvent | undefined {
  if (kind === 'session-created' || kind === 'finalized') return { ...base, kind };
  if (kind === 'error') return typeof record.message === 'string' ? { ...base, kind, message: record.message } : undefined;
  if (typeof record.turn !== 'number') return undefined;
  if (kind === 'turn-started' || kind === 'chair-started' || kind === 'chair-completed' || kind === 'awaiting-founder') {
    return { ...base, kind, turn: record.turn };
  }
  if (kind === 'chair-delta') {
    return typeof record.delta === 'string' ? { ...base, kind, turn: record.turn, delta: record.delta } : undefined;
  }
  if (kind === 'quota-paused') {
    return typeof record.message === 'string' ? { ...base, kind, turn: record.turn, message: record.message } : undefined;
  }
  if (kind === 'round-completed') {
    return typeof record.consensusReached === 'boolean'
      ? { ...base, kind, turn: record.turn, consensusReached: record.consensusReached }
      : undefined;
  }
  if (typeof record.seatId !== 'string') return undefined;
  if (kind === 'seat-started' || kind === 'seat-completed') return { ...base, kind, turn: record.turn, seatId: record.seatId };
  if (kind === 'seat-delta' && typeof record.delta === 'string') {
    return { ...base, kind, turn: record.turn, seatId: record.seatId, delta: record.delta };
  }
  return undefined;
}
