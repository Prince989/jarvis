import type { DepartmentId } from './departments.js';

export interface IcmDepartmentInfo {
  readonly id: DepartmentId;
  readonly path: string;
}

export type IcmDocumentType = 'agents' | 'abstract' | 'overview' | 'guardrails';

const ICM_DOCUMENT_TYPES: readonly IcmDocumentType[] = [
  'agents',
  'abstract',
  'overview',
  'guardrails',
];

export function isIcmDocumentType(value: string): value is IcmDocumentType {
  return ICM_DOCUMENT_TYPES.some((item) => item === value);
}

export interface FounderProfileBundle {
  readonly styleAndValues: string;
  readonly learnedPreferences: string;
  readonly weeklyPulse: string;
}
