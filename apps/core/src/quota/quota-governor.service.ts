import { Injectable } from '@nestjs/common';
import {
  SHIADATA_POLICY,
  isDepartmentId,
  isExecutionModelTier,
  type DepartmentId,
  type QuotaAction,
  type QuotaDecision,
  type QuotaSnapshot,
} from '@jarvis/shared';
import { QuotaSnapshotError, ShiadataPolicyViolationError } from './quota.errors.js';
import { QUOTA_THRESHOLDS, type QuotaEvaluationInput } from './quota.policy.js';

const WINDOW_KINDS = ['5h', 'weekly'] as const;

type WindowKind = (typeof WINDOW_KINDS)[number];

interface WindowUtilization {
  readonly windowKind: WindowKind;
  readonly percent: number;
}

@Injectable()
export class QuotaGovernorService {
  evaluate(input: QuotaEvaluationInput): QuotaDecision {
    if (typeof input.departmentId !== 'string' || !isDepartmentId(input.departmentId)) {
      throw new QuotaSnapshotError(`Invalid department: ${String(input.departmentId)}.`);
    }
    if (input.departmentId === 'shiadata' && input.requestedModel !== SHIADATA_POLICY.model) {
      throw new ShiadataPolicyViolationError(String(input.requestedModel));
    }
    if (!isExecutionModelTier(input.requestedModel)) {
      throw new QuotaSnapshotError(`Invalid execution model: ${String(input.requestedModel)}.`);
    }
    return decide(input, worstWindow(input));
  }
}

function decide(input: QuotaEvaluationInput, worst: WindowUtilization): QuotaDecision {
  const where = `${worst.windowKind} at ${formatPercent(worst.percent)}%`;
  if (worst.percent >= QUOTA_THRESHOLDS.exhaustedPercent) {
    if (input.departmentId === 'shiadata') {
      return decision(
        input,
        'pause-checkpoint',
        `Worst window ${where} is exhausted. shiadata stays on ${SHIADATA_POLICY.model}.`,
      );
    }
    return decision(input, 'trigger-fallback', `Worst window ${where} is exhausted.`);
  }
  if (worst.percent >= QUOTA_THRESHOLDS.hardCeilingPercent) {
    if (input.departmentId === 'jarvis') {
      return decision(input, 'throttle', `Worst window ${where} reached the hard ceiling.`);
    }
    return decision(input, 'pause-checkpoint', `Worst window ${where} reached the hard ceiling.`);
  }
  if (worst.percent >= QUOTA_THRESHOLDS.softWarningPercent) {
    if (input.departmentId === 'product-factory') {
      return decision(input, 'throttle', `Worst window ${where} is a soft warning.`);
    }
    return decision(input, 'allow', `Soft warning: worst window ${where}.`);
  }
  return decision(input, 'allow', `Worst window ${where} is under the soft warning.`);
}

function decision(input: QuotaEvaluationInput, action: QuotaAction, reason: string): QuotaDecision {
  return {
    action,
    departmentId: input.departmentId,
    reason,
    evaluatedAt: input.evaluatedAt,
  };
}

function worstWindow(input: QuotaEvaluationInput): WindowUtilization {
  if (typeof input.evaluatedAt !== 'string' || input.evaluatedAt.trim() === '') {
    throw new QuotaSnapshotError('evaluatedAt is empty.');
  }
  if (!Array.isArray(input.snapshots)) {
    throw new QuotaSnapshotError('Quota snapshots must be a list.');
  }
  if (input.snapshots.length === 0) {
    throw new QuotaSnapshotError('Quota snapshots are empty.');
  }
  const seen = new Set<WindowKind>();
  let worst: WindowUtilization | undefined;
  for (const snapshot of input.snapshots) {
    const utilization = readUtilization(input.departmentId, snapshot);
    if (seen.has(utilization.windowKind)) {
      throw new QuotaSnapshotError(`Duplicate quota window: ${utilization.windowKind}.`);
    }
    seen.add(utilization.windowKind);
    if (worst === undefined || utilization.percent > worst.percent) {
      worst = utilization;
    }
  }
  if (!seen.has('5h') || !seen.has('weekly') || worst === undefined) {
    throw new QuotaSnapshotError('Quota snapshots must include both 5h and weekly windows.');
  }
  return worst;
}

function readUtilization(departmentId: DepartmentId, snapshot: QuotaSnapshot): WindowUtilization {
  if (snapshot === null || typeof snapshot !== 'object') {
    throw new QuotaSnapshotError('Quota snapshot is missing.');
  }
  if (snapshot.departmentId !== departmentId) {
    throw new QuotaSnapshotError(
      `Quota snapshot department ${snapshot.departmentId} does not match ${departmentId}.`,
    );
  }
  if (!isWindowKind(snapshot.windowKind)) {
    throw new QuotaSnapshotError(`Invalid quota window: ${String(snapshot.windowKind)}.`);
  }
  if (!isPresentText(snapshot.capturedAt) || !isPresentText(snapshot.resetsAt)) {
    throw new QuotaSnapshotError(`Quota window ${snapshot.windowKind} is missing timestamps.`);
  }
  if (!Number.isFinite(snapshot.limit) || snapshot.limit <= 0) {
    throw new QuotaSnapshotError(`Quota window ${snapshot.windowKind} has an invalid limit.`);
  }
  if (!Number.isFinite(snapshot.used) || snapshot.used < 0) {
    throw new QuotaSnapshotError(`Quota window ${snapshot.windowKind} has an invalid used amount.`);
  }
  const percent = (snapshot.used / snapshot.limit) * 100;
  if (!Number.isFinite(percent)) {
    throw new QuotaSnapshotError(`Quota window ${snapshot.windowKind} utilization is not finite.`);
  }
  return { windowKind: snapshot.windowKind, percent };
}

function isWindowKind(value: string): value is WindowKind {
  return WINDOW_KINDS.some((kind) => kind === value);
}

function isPresentText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function formatPercent(percent: number): string {
  const truncated = Math.floor(percent * 100) / 100;
  if (Number.isInteger(truncated)) {
    return String(truncated);
  }
  return truncated.toFixed(2);
}
