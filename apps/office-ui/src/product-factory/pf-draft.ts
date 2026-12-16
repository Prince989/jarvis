import {
  EXECUTION_MODEL_TIERS,
  isExecutionModelTier,
  PRODUCT_FACTORY_STAGES,
  type CreateProductRunRequest,
  type ExecutionModelTier,
  type ProductFactoryStage,
  type ProductFactoryStageModels,
} from '@jarvis/shared';

export interface ProductDraft {
  readonly projectId: string;
  readonly productName: string;
  readonly ideaBrief: string;
  readonly stageModels: ProductFactoryStageModels;
}

const SAFE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function presetProduct(): ProductDraft {
  return {
    projectId: '',
    productName: '',
    ideaBrief: '',
    stageModels: {
      '01_product': 'argon',
      '02_architecture': 'hydrogen-high',
      '03_design': 'argon',
      '04_build': 'argon',
      '05_qa': 'hydrogen-high',
      '06_release': 'flash',
    },
  };
}

export function suggestProjectId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug === '' ? '' : slug;
}

export function productDraftErrors(draft: ProductDraft): readonly string[] {
  const errors: string[] = [];
  if (!SAFE_ID.test(draft.projectId)) errors.push('Project id must be a lowercase safe id.');
  if (draft.productName.trim() === '') errors.push('Product name is required.');
  if (draft.ideaBrief.trim() === '') errors.push('Idea brief is required.');
  errors.push(...modelErrors(draft.stageModels));
  return errors;
}

export function modelErrors(models: unknown): readonly string[] {
  if (typeof models !== 'object' || models === null || Array.isArray(models)) return ['stageModels was unreadable.'];
  const record: Record<string, unknown> = { ...models };
  const errors: string[] = [];
  for (const stage of PRODUCT_FACTORY_STAGES) {
    if (!isExecutionModelTier(record[stage])) errors.push(`Invalid stage model: ${stage}.`);
  }
  return errors;
}

export function buildProductRequest(draft: ProductDraft): CreateProductRunRequest {
  return {
    projectId: draft.projectId,
    productName: draft.productName.trim(),
    ideaBrief: draft.ideaBrief.trim(),
    stageModels: draft.stageModels,
  };
}

export function stageModelChoices(): readonly ExecutionModelTier[] {
  return EXECUTION_MODEL_TIERS;
}

export function setStageModel(draft: ProductDraft, stage: ProductFactoryStage, model: ExecutionModelTier): ProductDraft {
  return { ...draft, stageModels: { ...draft.stageModels, [stage]: model } };
}
