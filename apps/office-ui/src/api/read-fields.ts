import {
  isDepartmentId,
  isExecutionModelTier,
  isMeetingMode,
  isMeetingTrigger,
  type DepartmentId,
  type ExecutionModelTier,
  type MeetingMode,
  type MeetingSpeakerKind,
  type MeetingStatus,
  type MeetingTrigger,
} from '@jarvis/shared';
import { CoreApiError } from './core-error.js';

const SPEAKERS: readonly MeetingSpeakerKind[] = ['founder', 'jarvis', 'team-lead'];
const STATUSES: readonly MeetingStatus[] = ['open', 'running-turn', 'awaiting-founder', 'paused-quota', 'finalized'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw unreadable(label);
  return value;
}

export function readString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw unreadable(label);
  return value;
}

export function readBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw unreadable(label);
  return value;
}

export function readList(value: unknown, label: string): readonly unknown[] {
  if (!Array.isArray(value)) throw unreadable(label);
  return value;
}

export function readOptional(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  return readString(value, label);
}

export function readDepartment(value: unknown, label: string): DepartmentId {
  if (typeof value !== 'string' || !isDepartmentId(value)) throw unreadable(label);
  return value;
}

export function readModel(value: unknown, label: string): ExecutionModelTier {
  if (!isExecutionModelTier(value)) throw unreadable(label);
  return value;
}

export function readMode(value: unknown): MeetingMode {
  if (!isMeetingMode(value)) throw unreadable('mode');
  return value;
}

export function readTrigger(value: unknown): MeetingTrigger {
  if (!isMeetingTrigger(value)) throw unreadable('trigger');
  return value;
}

export function readSpeaker(value: unknown): MeetingSpeakerKind {
  if (!SPEAKERS.some((item) => item === value)) throw unreadable('speaker');
  return asSpeaker(value);
}

export function readStatus(value: unknown): MeetingStatus {
  if (typeof value !== 'string' || !STATUSES.some((item) => item === value)) throw unreadable('status');
  return narrowStatus(value);
}

function asSpeaker(value: unknown): MeetingSpeakerKind {
  if (value === 'founder' || value === 'jarvis' || value === 'team-lead') return value;
  throw unreadable('speaker');
}

function narrowStatus(value: string): MeetingStatus {
  if (STATUSES.some((item) => item === value)) return matchStatus(value);
  throw unreadable('status');
}

function matchStatus(value: string): MeetingStatus {
  const found = STATUSES.find((item) => item === value);
  if (found === undefined) throw unreadable('status');
  return found;
}

function unreadable(label: string): CoreApiError {
  return new CoreApiError(200, `${label} was unreadable.`);
}
