import { CoreApiError } from './core-error.js';
import type {
  MeetingChairConfig,
  MeetingConvener,
  MeetingSeatConfig,
  MeetingSeatReply,
  MeetingSessionView,
  MeetingTurnRecord,
} from '@jarvis/shared';
import {
  readBoolean,
  readDepartment,
  readList,
  readModel,
  readMode,
  readOptional,
  readRecord,
  readSpeaker,
  readStatus,
  readString,
  readTrigger,
} from './read-fields.js';

export function readSessions(value: unknown): readonly MeetingSessionView[] {
  return readList(value, 'meetings').map(readSession);
}

export function readSession(value: unknown): MeetingSessionView {
  const record = readRecord(value, 'meeting');
  const view: MeetingSessionView = {
    sessionId: readString(record.sessionId, 'sessionId'),
    mode: readMode(record.mode),
    departmentId: readDepartment(record.departmentId, 'departmentId'),
    convener: readConvener(record.convener),
    trigger: readTrigger(record.trigger),
    triggerReason: readString(record.triggerReason, 'triggerReason'),
    topic: readString(record.topic, 'topic'),
    status: readStatus(record.status),
    seats: readList(record.seats, 'seats').map(readSeat),
    chair: readChair(record.chair),
    turns: readList(record.turns, 'turns').map(readTurn),
    createdAt: readString(record.createdAt, 'createdAt'),
    updatedAt: readString(record.updatedAt, 'updatedAt'),
  };
  const implementPath = readOptional(record.implementPath, 'implementPath');
  const stopReason = readOptional(record.stopReason, 'stopReason');
  return {
    ...view,
    ...(implementPath !== undefined ? { implementPath } : {}),
    ...(stopReason !== undefined ? { stopReason } : {}),
  };
}

function readConvener(value: unknown): MeetingConvener {
  const record = readRecord(value, 'convener');
  return {
    kind: readSpeaker(record.kind),
    label: readString(record.label, 'convener.label'),
    departmentId: readDepartment(record.departmentId, 'convener.departmentId'),
  };
}

function readChair(value: unknown): MeetingChairConfig {
  const record = readRecord(value, 'chair');
  return {
    role: readString(record.role, 'chair.role'),
    departmentId: readDepartment(record.departmentId, 'chair.departmentId'),
    model: readModel(record.model, 'chair.model'),
  };
}

function readSeat(value: unknown): MeetingSeatConfig {
  const record = readRecord(value, 'seat');
  return {
    seatId: readString(record.seatId, 'seatId'),
    role: readString(record.role, 'seat.role'),
    departmentId: readDepartment(record.departmentId, 'seat.departmentId'),
    model: readModel(record.model, 'seat.model'),
    directive: readString(record.directive, 'seat.directive'),
  };
}

function readTurn(value: unknown): MeetingTurnRecord {
  const record = readRecord(value, 'turn');
  const turn = record.turn;
  if (typeof turn !== 'number' || !Number.isInteger(turn) || turn < 1) {
    throw new CoreApiError(200, 'turn was unreadable.');
  }
  return {
    turn,
    speaker: readSpeaker(record.speaker),
    openingMessage: readString(record.openingMessage, 'openingMessage'),
    seatReplies: readList(record.seatReplies, 'seatReplies').map(readReply),
    chairSynthesis: readString(record.chairSynthesis, 'chairSynthesis'),
    synthesisArtifactPath: readString(record.synthesisArtifactPath, 'synthesisArtifactPath'),
    falsifiers: readLines(record.falsifiers, 'falsifiers'),
    teamBriefings: readLines(record.teamBriefings, 'teamBriefings'),
    questionsForFounder: readLines(record.questionsForFounder, 'questionsForFounder'),
    blockingEscalations: readLines(record.blockingEscalations, 'blockingEscalations'),
    consensusReached: readBoolean(record.consensusReached, 'consensusReached'),
    createdAt: readString(record.createdAt, 'turn.createdAt'),
  };
}

function readReply(value: unknown): MeetingSeatReply {
  const record = readRecord(value, 'reply');
  return {
    seatId: readString(record.seatId, 'reply.seatId'),
    role: readString(record.role, 'reply.role'),
    departmentId: readDepartment(record.departmentId, 'reply.departmentId'),
    model: readModel(record.model, 'reply.model'),
    content: readString(record.content, 'reply.content'),
    artifactPath: readString(record.artifactPath, 'artifactPath'),
  };
}

function readLines(value: unknown, label: string): readonly string[] {
  return readList(value, label).map((item) => readString(item, label));
}
