import {
  MEETING_MIN_SEATS,
  SHIADATA_POLICY,
  isDepartmentId,
  isExecutionModelTier,
  type DepartmentId,
  type ExecutionModelTier,
  type MeetingChairConfig,
  type MeetingConvener,
  type MeetingSeatConfig,
  type MeetingSpeakerKind,
} from '@jarvis/shared';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { MeetingValidationError } from './meeting.errors.js';
import { assertSafeMeetingId } from './meeting.ids.js';

const SPEAKERS: readonly MeetingSpeakerKind[] = ['founder', 'jarvis', 'team-lead'];

export function readRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new MeetingValidationError(`${label} is missing.`);
  }
  return value;
}

export function readText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new MeetingValidationError(`${label} is empty.`);
  }
  return value;
}

export function readOptionalText(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  return readText(value, label);
}

export function readOptionalId(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  assertSafeMeetingId(value, label);
  return value;
}

export function readDepartment(value: unknown): DepartmentId {
  if (typeof value !== 'string' || !isDepartmentId(value)) {
    throw new MeetingValidationError(`Invalid department: ${String(value)}.`);
  }
  return value;
}

export function readSpeaker(value: unknown): MeetingSpeakerKind {
  if (!isSpeaker(value)) {
    throw new MeetingValidationError(`Invalid speaker: ${String(value)}.`);
  }
  return value;
}

export function readConvener(value: unknown): MeetingConvener {
  const record = readRecord(value, 'Meeting convener');
  return {
    kind: readSpeaker(record.kind),
    label: readText(record.label, 'convener.label'),
    departmentId: readDepartment(record.departmentId),
  };
}

export function readSeats(value: unknown): readonly MeetingSeatConfig[] {
  if (!Array.isArray(value) || value.length < MEETING_MIN_SEATS) {
    throw new MeetingValidationError(`Meeting requires at least ${MEETING_MIN_SEATS} seats.`);
  }
  const seen = new Set<string>();
  const seats: MeetingSeatConfig[] = [];
  for (const entry of value) {
    seats.push(readSeat(entry, seen));
  }
  return seats;
}

export function readChair(
  value: unknown,
  departmentId: DepartmentId,
  seats: readonly MeetingSeatConfig[],
): MeetingChairConfig {
  const record = readRecord(value, 'Meeting chair');
  const locked = departmentId === 'shiadata' || seats.some((seat) => seat.departmentId === 'shiadata');
  return {
    role: readText(record.role, 'chair.role'),
    departmentId: readDepartment(record.departmentId),
    model: readLockedModel(record.model, 'chair model', locked),
  };
}

function readSeat(value: unknown, seen: Set<string>): MeetingSeatConfig {
  const record = readRecord(value, 'Meeting seat');
  assertSafeMeetingId(record.seatId, 'seatId');
  if (seen.has(record.seatId)) {
    throw new MeetingValidationError(`Duplicate seatId: ${record.seatId}.`);
  }
  seen.add(record.seatId);
  const departmentId = readDepartment(record.departmentId);
  return {
    seatId: record.seatId,
    role: readText(record.role, 'seat role'),
    departmentId,
    directive: readText(record.directive, 'seat directive'),
    model: readLockedModel(record.model, 'seat model', departmentId === 'shiadata'),
  };
}

function readLockedModel(value: unknown, label: string, locked: boolean): ExecutionModelTier {
  if (locked && value !== SHIADATA_POLICY.model) {
    throw new ShiadataPolicyViolationError(String(value));
  }
  if (!isExecutionModelTier(value)) {
    throw new MeetingValidationError(`Invalid ${label}: ${String(value)}.`);
  }
  return value;
}

function isSpeaker(value: unknown): value is MeetingSpeakerKind {
  return SPEAKERS.some((item) => item === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
