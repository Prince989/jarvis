import {
  isDepartmentId,
  isExecutionModelTier,
  isMeetingMode,
  isMeetingTrigger,
  type DepartmentId,
  type ExecutionModelTier,
  type MeetingChairConfig,
  type MeetingConvener,
  type MeetingMode,
  type MeetingSeatConfig,
  type MeetingSeatReply,
  type MeetingSpeakerKind,
  type MeetingTrigger,
  type MeetingTurnRecord,
} from '@jarvis/shared';
import { MeetingProtocolError } from './meeting.errors.js';

const SPEAKERS: readonly MeetingSpeakerKind[] = ['founder', 'jarvis', 'team-lead'];

export function readMode(value: unknown): MeetingMode {
  if (!isMeetingMode(value)) throw unreadable();
  return value;
}

export function readTrigger(value: unknown): MeetingTrigger {
  if (!isMeetingTrigger(value)) throw unreadable();
  return value;
}

export function readConvener(value: unknown): MeetingConvener {
  const record = readRecord(value);
  return {
    kind: readSpeaker(record.kind),
    label: readText(record.label),
    departmentId: readDepartment(record.departmentId),
  };
}

export function readChair(value: unknown): MeetingChairConfig {
  const record = readRecord(value);
  return {
    role: readText(record.role),
    departmentId: readDepartment(record.departmentId),
    model: readModel(record.model),
  };
}

export function readSeat(value: unknown): MeetingSeatConfig {
  const record = readRecord(value);
  return {
    seatId: readText(record.seatId),
    role: readText(record.role),
    departmentId: readDepartment(record.departmentId),
    model: readModel(record.model),
    directive: readText(record.directive),
  };
}

export function readTurn(value: unknown): MeetingTurnRecord {
  const record = readRecord(value);
  const turn = record.turn;
  if (typeof turn !== 'number' || !Number.isInteger(turn) || turn < 1) throw unreadable();
  const consensusReached = record.consensusReached;
  if (typeof consensusReached !== 'boolean') throw unreadable();
  return {
    turn,
    speaker: readSpeaker(record.speaker),
    openingMessage: readText(record.openingMessage),
    seatReplies: readArray(record.seatReplies).map(readReply),
    chairSynthesis: readText(record.chairSynthesis),
    synthesisArtifactPath: readText(record.synthesisArtifactPath),
    falsifiers: readLines(record.falsifiers),
    teamBriefings: readLines(record.teamBriefings),
    questionsForFounder: readLines(record.questionsForFounder),
    blockingEscalations: readLines(record.blockingEscalations),
    consensusReached,
    createdAt: readText(record.createdAt),
  };
}

export function readDepartment(value: unknown): DepartmentId {
  if (typeof value !== 'string' || !isDepartmentId(value)) throw unreadable();
  return value;
}

export function readRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw unreadable();
  return value;
}

export function readArray(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw unreadable();
  return value;
}

export function readText(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw unreadable();
  return value;
}

export function readOptional(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return readText(value);
}

function readReply(value: unknown): MeetingSeatReply {
  const record = readRecord(value);
  return {
    seatId: readText(record.seatId),
    role: readText(record.role),
    departmentId: readDepartment(record.departmentId),
    model: readModel(record.model),
    content: readText(record.content),
    artifactPath: readText(record.artifactPath),
  };
}

function readLines(value: unknown): readonly string[] {
  return readArray(value).map(readText);
}

function readSpeaker(value: unknown): MeetingSpeakerKind {
  if (!isSpeaker(value)) throw unreadable();
  return value;
}

function readModel(value: unknown): ExecutionModelTier {
  if (!isExecutionModelTier(value)) throw unreadable();
  return value;
}

function isSpeaker(value: unknown): value is MeetingSpeakerKind {
  return SPEAKERS.some((item) => item === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unreadable(): MeetingProtocolError {
  return new MeetingProtocolError('Meeting session file is unreadable.');
}
