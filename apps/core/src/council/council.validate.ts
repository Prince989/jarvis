import {
  COUNCIL_DEFAULT_MAX_ROUNDS,
  COUNCIL_HARD_MAX_ROUNDS,
  COUNCIL_MIN_SEATS,
  SHIADATA_POLICY,
  isDepartmentId,
  isExecutionModelTier,
  type CouncilRunRequest,
  type ExecutionModelTier,
} from '@jarvis/shared';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';
import { CouncilValidationError } from './council.errors.js';
import { assertSafeCouncilId } from './council.ids.js';

export function validateCouncilRun(request: CouncilRunRequest): number {
  if (typeof request.departmentId !== 'string' || !isDepartmentId(request.departmentId)) {
    throw new CouncilValidationError(`Invalid department: ${String(request.departmentId)}.`);
  }
  requiredText(request.topic, 'topic');
  requiredText(request.problemStatement, 'problemStatement');
  requiredText(request.evaluatedAt, 'evaluatedAt');
  assertSafeCouncilId(request.runId, 'runId');
  if (!Array.isArray(request.seats) || request.seats.length < COUNCIL_MIN_SEATS) {
    throw new CouncilValidationError(`Council requires at least ${COUNCIL_MIN_SEATS} seats.`);
  }
  const seen = new Set<string>();
  for (const seat of request.seats) {
    if (seat === null || typeof seat !== 'object') {
      throw new CouncilValidationError('Council seat is missing.');
    }
    assertSafeCouncilId(seat.seatId, 'seatId');
    if (seen.has(seat.seatId)) {
      throw new CouncilValidationError(`Duplicate seatId: ${seat.seatId}.`);
    }
    seen.add(seat.seatId);
    requiredText(seat.role, 'seat role');
    requiredText(seat.directive, 'seat directive');
  }
  const maxRounds = resolveMaxRounds(request.maxRounds);
  assertModels(request);
  return maxRounds;
}

function assertModels(request: CouncilRunRequest): void {
  const models: readonly ExecutionModelTier[] = [
    request.synthesizerModel,
    ...request.seats.map((seat) => seat.model),
  ];
  if (request.departmentId === 'shiadata') {
    for (const model of models) {
      if (model !== SHIADATA_POLICY.model) {
        throw new ShiadataPolicyViolationError(String(model));
      }
    }
  }
  for (const model of models) {
    if (!isExecutionModelTier(model)) {
      throw new CouncilValidationError(`Invalid execution model: ${String(model)}.`);
    }
  }
}

function resolveMaxRounds(value: number | undefined): number {
  const maxRounds = value === undefined ? COUNCIL_DEFAULT_MAX_ROUNDS : value;
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > COUNCIL_HARD_MAX_ROUNDS) {
    throw new CouncilValidationError(
      `maxRounds must be an integer from 1 to ${COUNCIL_HARD_MAX_ROUNDS}.`,
    );
  }
  return maxRounds;
}

function requiredText(value: unknown, label: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CouncilValidationError(`${label} is empty.`);
  }
}
