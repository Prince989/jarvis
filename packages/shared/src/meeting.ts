import type { DepartmentId, ExecutionModelTier } from './departments.js';

export const MEETING_MODES = Object.freeze([
  'founder-interactive',
  'jarvis-cross-team',
  'team-internal',
] as const);

export const MEETING_TRIGGERS = Object.freeze([
  'founder-request',
  'issue-detected',
  'cross-team-alignment',
  'team-sync',
  'handoff',
] as const);

export const MEETING_MIN_SEATS = 1;
export const MEETING_DEFAULT_MAX_ROUNDS = 2;
export const MEETING_HARD_MAX_ROUNDS = 3;

export type MeetingMode = (typeof MEETING_MODES)[number];
export type MeetingTrigger = (typeof MEETING_TRIGGERS)[number];
export type MeetingSpeakerKind = 'founder' | 'jarvis' | 'team-lead';

export type MeetingStatus =
  | 'open'
  | 'running-turn'
  | 'awaiting-founder'
  | 'paused-quota'
  | 'finalized';

export function isMeetingMode(value: unknown): value is MeetingMode {
  return MEETING_MODES.some((item) => item === value);
}

export function isMeetingTrigger(value: unknown): value is MeetingTrigger {
  return MEETING_TRIGGERS.some((item) => item === value);
}

export interface MeetingConvener {
  readonly kind: MeetingSpeakerKind;
  readonly label: string;
  readonly departmentId: DepartmentId;
}

export interface MeetingChairConfig {
  readonly role: string;
  readonly departmentId: DepartmentId;
  readonly model: ExecutionModelTier;
}

export interface MeetingSeatConfig {
  readonly seatId: string;
  readonly role: string;
  readonly departmentId: DepartmentId;
  readonly model: ExecutionModelTier;
  readonly directive: string;
}

export interface CreateMeetingRequest {
  readonly sessionId?: string;
  readonly mode: MeetingMode;
  readonly departmentId: DepartmentId;
  readonly convener: MeetingConvener;
  readonly trigger: MeetingTrigger;
  readonly triggerReason: string;
  readonly topic: string;
  readonly chair: MeetingChairConfig;
  readonly seats: readonly MeetingSeatConfig[];
  readonly createdAt?: string;
}

export interface PostMeetingTurnRequest {
  readonly speaker: MeetingSpeakerKind;
  readonly message: string;
  readonly evaluatedAt?: string;
}

export interface RunAutonomousMeetingRequest {
  readonly agenda: string;
  readonly maxRounds?: number;
  readonly evaluatedAt?: string;
}

export interface MeetingSeatReply {
  readonly seatId: string;
  readonly role: string;
  readonly departmentId: DepartmentId;
  readonly model: ExecutionModelTier;
  readonly content: string;
  readonly artifactPath: string;
}

export interface MeetingTurnRecord {
  readonly turn: number;
  readonly speaker: MeetingSpeakerKind;
  readonly openingMessage: string;
  readonly seatReplies: readonly MeetingSeatReply[];
  readonly chairSynthesis: string;
  readonly synthesisArtifactPath: string;
  readonly falsifiers: readonly string[];
  readonly teamBriefings: readonly string[];
  readonly questionsForFounder: readonly string[];
  readonly blockingEscalations: readonly string[];
  readonly consensusReached: boolean;
  readonly createdAt: string;
}

export interface MeetingSessionView {
  readonly sessionId: string;
  readonly mode: MeetingMode;
  readonly departmentId: DepartmentId;
  readonly convener: MeetingConvener;
  readonly trigger: MeetingTrigger;
  readonly triggerReason: string;
  readonly topic: string;
  readonly status: MeetingStatus;
  readonly seats: readonly MeetingSeatConfig[];
  readonly chair: MeetingChairConfig;
  readonly turns: readonly MeetingTurnRecord[];
  readonly implementPath?: string;
  readonly stopReason?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

type MeetingStreamBase = {
  readonly sessionId: string;
  readonly timestamp: string;
};

export type MeetingStreamEvent =
  | (MeetingStreamBase & { readonly kind: 'session-created' })
  | (MeetingStreamBase & { readonly kind: 'turn-started'; readonly turn: number })
  | (MeetingStreamBase & { readonly kind: 'seat-started'; readonly turn: number; readonly seatId: string })
  | (MeetingStreamBase & {
      readonly kind: 'seat-delta';
      readonly turn: number;
      readonly seatId: string;
      readonly delta: string;
    })
  | (MeetingStreamBase & { readonly kind: 'seat-completed'; readonly turn: number; readonly seatId: string })
  | (MeetingStreamBase & { readonly kind: 'chair-started'; readonly turn: number })
  | (MeetingStreamBase & { readonly kind: 'chair-delta'; readonly turn: number; readonly delta: string })
  | (MeetingStreamBase & { readonly kind: 'chair-completed'; readonly turn: number })
  | (MeetingStreamBase & {
      readonly kind: 'round-completed';
      readonly turn: number;
      readonly consensusReached: boolean;
    })
  | (MeetingStreamBase & { readonly kind: 'awaiting-founder'; readonly turn: number })
  | (MeetingStreamBase & { readonly kind: 'quota-paused'; readonly turn: number; readonly message: string })
  | (MeetingStreamBase & { readonly kind: 'finalized' })
  | (MeetingStreamBase & { readonly kind: 'error'; readonly message: string });
