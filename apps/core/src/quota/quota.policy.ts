import type { DepartmentId, ModelTier, QuotaSnapshot } from '@jarvis/shared';

export const QUOTA_THRESHOLDS = Object.freeze({
  softWarningPercent: 75,
  hardCeilingPercent: 90,
  exhaustedPercent: 100,
} as const);

export interface QuotaEvaluationInput {
  readonly departmentId: DepartmentId;
  readonly requestedModel: ModelTier;
  readonly snapshots: readonly QuotaSnapshot[];
  readonly evaluatedAt: string;
}
