import type { DepartmentId } from './departments.js';

export interface QuotaWindow {
  readonly departmentId: DepartmentId;
  readonly windowKind: '5h' | 'weekly';
  readonly startsAt: string;
  readonly endsAt: string;
  readonly resetsAt: string;
}

export interface QuotaSnapshot {
  readonly departmentId: DepartmentId;
  readonly windowKind: '5h' | 'weekly';
  readonly limit: number;
  readonly used: number;
  readonly capturedAt: string;
  readonly resetsAt: string;
}

export type QuotaAction = 'allow' | 'throttle' | 'pause-checkpoint' | 'trigger-fallback';

export interface QuotaDecision {
  readonly action: QuotaAction;
  readonly departmentId: DepartmentId;
  readonly reason: string;
  readonly evaluatedAt: string;
}
