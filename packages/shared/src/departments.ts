export type DepartmentId = 'jarvis' | 'shiadata' | 'product-factory';

export type ModelTier = 'hydrogen-high' | 'argon' | 'flash' | 'free-tier-hydrogen';

export const EXECUTION_MODEL_TIERS = Object.freeze(['hydrogen-high', 'argon', 'flash'] as const);

export type ExecutionModelTier = (typeof EXECUTION_MODEL_TIERS)[number];

export const DEPARTMENT_IDS: readonly DepartmentId[] = Object.freeze([
  'jarvis',
  'shiadata',
  'product-factory',
]);

export const SHIADATA_POLICY = Object.freeze({
  model: 'hydrogen-high',
  allowDowngrade: false,
  verbatimEvidenceRequired: true,
} as const satisfies {
  model: ModelTier;
  allowDowngrade: false;
  verbatimEvidenceRequired: true;
});

export type ShiadataPolicy = typeof SHIADATA_POLICY;

export function isDepartmentId(value: string): value is DepartmentId {
  return DEPARTMENT_IDS.some((item) => item === value);
}

export function isExecutionModelTier(value: unknown): value is ExecutionModelTier {
  return EXECUTION_MODEL_TIERS.some((item) => item === value);
}
