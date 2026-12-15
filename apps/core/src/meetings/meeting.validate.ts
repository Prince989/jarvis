import {
  MEETING_DEFAULT_MAX_ROUNDS,
  MEETING_HARD_MAX_ROUNDS,
  MEETING_MIN_SEATS,
  isMeetingMode,
  isMeetingTrigger,
  type CreateMeetingRequest,
  type DepartmentId,
  type MeetingChairConfig,
  type MeetingConvener,
  type MeetingMode,
  type MeetingSeatConfig,
  type MeetingTrigger,
  type PostMeetingTurnRequest,
  type RunAutonomousMeetingRequest,
} from '@jarvis/shared';
import { MeetingValidationError } from './meeting.errors.js';
import {
  readChair,
  readConvener,
  readDepartment,
  readOptionalId,
  readOptionalText,
  readRecord,
  readSeats,
  readSpeaker,
  readText,
} from './meeting.validate.fields.js';

const CROSS_TEAM_MIN_SEATS = 2;
const CROSS_TEAM_TRIGGERS: readonly MeetingTrigger[] = ['issue-detected', 'cross-team-alignment', 'handoff'];
const TEAM_TRIGGERS: readonly MeetingTrigger[] = ['team-sync', 'issue-detected', 'handoff'];

export function validateCreateMeeting(body: unknown): CreateMeetingRequest {
  const record = readRecord(body, 'Meeting request');
  const mode = readMode(record.mode);
  const departmentId = readDepartment(record.departmentId);
  const convener = readConvener(record.convener);
  const trigger = readTrigger(record.trigger);
  const triggerReason = readText(record.triggerReason, 'triggerReason');
  const topic = readText(record.topic, 'topic');
  const seats = readSeats(record.seats);
  const chair = readChair(record.chair, departmentId, seats);
  assertMode(mode, departmentId, convener, chair, seats, trigger);
  return {
    mode,
    departmentId,
    convener,
    trigger,
    triggerReason,
    topic,
    chair,
    seats,
    sessionId: readOptionalId(record.sessionId, 'sessionId'),
    createdAt: readOptionalText(record.createdAt, 'createdAt'),
  };
}

export function validateMeetingTurn(body: unknown): PostMeetingTurnRequest {
  const record = readRecord(body, 'Meeting turn');
  return {
    speaker: readSpeaker(record.speaker),
    message: readText(record.message, 'message'),
    evaluatedAt: readOptionalText(record.evaluatedAt, 'evaluatedAt'),
  };
}

export function validateAutonomousRun(body: unknown): RunAutonomousMeetingRequest {
  const record = readRecord(body, 'Autonomous meeting');
  return {
    agenda: readText(record.agenda, 'agenda'),
    maxRounds: readMaxRounds(record.maxRounds),
    evaluatedAt: readOptionalText(record.evaluatedAt, 'evaluatedAt'),
  };
}

function assertMode(
  mode: MeetingMode,
  departmentId: DepartmentId,
  convener: MeetingConvener,
  chair: MeetingChairConfig,
  seats: readonly MeetingSeatConfig[],
  trigger: MeetingTrigger,
): void {
  if (mode === 'founder-interactive') {
    if (
      convener.kind !== 'founder' ||
      chair.departmentId !== 'jarvis' ||
      seats.length < MEETING_MIN_SEATS ||
      trigger !== 'founder-request'
    ) {
      throw new MeetingValidationError('founder-interactive meeting is invalid.');
    }
    return;
  }
  if (mode === 'jarvis-cross-team') {
    if (
      convener.kind !== 'jarvis' ||
      convener.departmentId !== 'jarvis' ||
      chair.departmentId !== 'jarvis' ||
      seats.length < CROSS_TEAM_MIN_SEATS ||
      !allowsTrigger(trigger, CROSS_TEAM_TRIGGERS)
    ) {
      throw new MeetingValidationError('jarvis-cross-team meeting requires Jarvis and at least 2 seats.');
    }
    return;
  }
  if (
    convener.kind !== 'team-lead' ||
    convener.departmentId !== departmentId ||
    chair.departmentId !== departmentId ||
    seats.length < MEETING_MIN_SEATS ||
    !allowsTrigger(trigger, TEAM_TRIGGERS)
  ) {
    throw new MeetingValidationError('team-internal meeting is invalid.');
  }
  for (const seat of seats) {
    if (seat.departmentId !== departmentId) {
      throw new MeetingValidationError(`team-internal seat left the department: ${seat.seatId}.`);
    }
  }
}

function allowsTrigger(trigger: MeetingTrigger, allowed: readonly MeetingTrigger[]): boolean {
  return allowed.some((item) => item === trigger);
}

function readMode(value: unknown): MeetingMode {
  if (!isMeetingMode(value)) {
    throw new MeetingValidationError(`Invalid mode: ${String(value)}.`);
  }
  return value;
}

function readTrigger(value: unknown): MeetingTrigger {
  if (!isMeetingTrigger(value)) {
    throw new MeetingValidationError(`Invalid trigger: ${String(value)}.`);
  }
  return value;
}

function readMaxRounds(value: unknown): number {
  if (value === undefined) return MEETING_DEFAULT_MAX_ROUNDS;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MEETING_HARD_MAX_ROUNDS) {
    throw new MeetingValidationError(`maxRounds must be an integer from 1 to ${MEETING_HARD_MAX_ROUNDS}.`);
  }
  return value;
}
