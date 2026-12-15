import type { CouncilRoundRecord, CouncilRunRequest, CouncilRunResult } from '@jarvis/shared';

export function pausedResult(
  request: CouncilRunRequest,
  rounds: readonly CouncilRoundRecord[],
  stopReason: string,
): CouncilRunResult {
  return {
    runId: request.runId,
    departmentId: request.departmentId,
    status: 'paused-quota',
    roundsCompleted: rounds.length,
    rounds,
    stopReason,
  };
}

export function abortedResult(
  request: CouncilRunRequest,
  rounds: readonly CouncilRoundRecord[],
): CouncilRunResult {
  return {
    runId: request.runId,
    departmentId: request.departmentId,
    status: 'aborted',
    roundsCompleted: rounds.length,
    rounds,
    stopReason: 'Council run aborted.',
  };
}
