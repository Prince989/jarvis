import type { MeetingSessionView, MeetingStatus } from '@jarvis/shared';
import { MeetingProtocolError } from './meeting.errors.js';
import {
  readArray,
  readChair,
  readConvener,
  readDepartment,
  readMode,
  readOptional,
  readRecord,
  readSeat,
  readText,
  readTrigger,
  readTurn,
} from './meeting.session.parts.js';

const STATUSES: readonly MeetingStatus[] = [
  'open',
  'running-turn',
  'awaiting-founder',
  'paused-quota',
  'finalized',
];

export function parseSessionJson(raw: string): MeetingSessionView {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new MeetingProtocolError('Meeting session file is unreadable.');
  }
  const record = readRecord(parsed);
  const view: MeetingSessionView = {
    sessionId: readText(record.sessionId),
    mode: readMode(record.mode),
    departmentId: readDepartment(record.departmentId),
    convener: readConvener(record.convener),
    trigger: readTrigger(record.trigger),
    triggerReason: readText(record.triggerReason),
    topic: readText(record.topic),
    status: readStatus(record.status),
    seats: readArray(record.seats).map(readSeat),
    chair: readChair(record.chair),
    turns: readArray(record.turns).map(readTurn),
    createdAt: readText(record.createdAt),
    updatedAt: readText(record.updatedAt),
  };
  const implementPath = readOptional(record.implementPath);
  const stopReason = readOptional(record.stopReason);
  return {
    ...view,
    ...(implementPath !== undefined ? { implementPath } : {}),
    ...(stopReason !== undefined ? { stopReason } : {}),
  };
}

function readStatus(value: unknown): MeetingStatus {
  if (typeof value !== 'string' || !isStatus(value)) {
    throw new MeetingProtocolError('Meeting session file is unreadable.');
  }
  return value;
}

function isStatus(value: string): value is MeetingStatus {
  return STATUSES.some((status) => status === value);
}
