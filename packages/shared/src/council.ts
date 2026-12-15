import type { DepartmentId, ExecutionModelTier } from './departments.js';

export const COUNCIL_MIN_SEATS = 2 as const;

export const COUNCIL_DEFAULT_MAX_ROUNDS = 2 as const;

export const COUNCIL_HARD_MAX_ROUNDS = 3 as const;

export interface CouncilSeatConfig {
  readonly seatId: string;
  readonly role: string;
  readonly model: ExecutionModelTier;
  readonly directive: string;
}

export interface CouncilRunRequest {
  readonly runId: string;
  readonly departmentId: DepartmentId;
  readonly topic: string;
  readonly problemStatement: string;
  readonly seats: readonly CouncilSeatConfig[];
  readonly synthesizerModel: ExecutionModelTier;
  readonly maxRounds?: number;
  readonly evaluatedAt: string;
  readonly signal?: AbortSignal;
}

export interface CouncilSeatSubmission {
  readonly seatId: string;
  readonly role: string;
  readonly model: ExecutionModelTier;
  readonly artifactPath: string;
}

export interface CouncilRoundRecord {
  readonly round: number;
  readonly submissions: readonly CouncilSeatSubmission[];
  readonly synthesisArtifactPath: string;
  readonly falsifiers: readonly string[];
  readonly consensusReached: boolean;
}

export type CouncilRunStatus = 'completed' | 'paused-quota' | 'aborted';

export interface CouncilRunResult {
  readonly runId: string;
  readonly departmentId: DepartmentId;
  readonly status: CouncilRunStatus;
  readonly roundsCompleted: number;
  readonly implementPath?: string;
  readonly rounds: readonly CouncilRoundRecord[];
  readonly stopReason?: string;
}
