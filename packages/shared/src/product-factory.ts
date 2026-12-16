import type { ExecutionModelTier } from './departments.js';

export const PRODUCT_FACTORY_STAGES = Object.freeze([
  '01_product',
  '02_architecture',
  '03_design',
  '04_build',
  '05_qa',
  '06_release',
] as const);

export const QA_LAYERS = Object.freeze(['functional', 'ux-anti-mediocrity', 'security-edge'] as const);

export const QA_TICKET_SEVERITIES = Object.freeze(['blocker', 'major', 'minor'] as const);

export const QA_MAX_DEV_CYCLES = 3;

export type ProductFactoryStage = (typeof PRODUCT_FACTORY_STAGES)[number];
export type QaLayer = (typeof QA_LAYERS)[number];
export type QaTicketSeverity = (typeof QA_TICKET_SEVERITIES)[number];

export type ProductFactoryStatus =
  | 'created'
  | 'running'
  | 'paused-quota'
  | 'escalated-blocked'
  | 'aborted'
  | 'released';

export interface ProductFactoryStageModels {
  readonly '01_product': ExecutionModelTier;
  readonly '02_architecture': ExecutionModelTier;
  readonly '03_design': ExecutionModelTier;
  readonly '04_build': ExecutionModelTier;
  readonly '05_qa': ExecutionModelTier;
  readonly '06_release': ExecutionModelTier;
}

export interface StartProductRunRequest {
  readonly projectId: string;
  readonly productName: string;
  readonly ideaBrief: string;
  readonly stageModels: ProductFactoryStageModels;
  readonly evaluatedAt: string;
  readonly signal?: AbortSignal;
}

export interface QaTicket {
  readonly ticketId: string;
  readonly cycle: number;
  readonly severity: QaTicketSeverity;
  readonly layer: QaLayer;
  readonly title: string;
  readonly reproSteps: readonly string[];
  readonly expected: string;
  readonly actual: string;
  readonly evidenceRef: string;
}

export interface QaCycleRecord {
  readonly cycle: number;
  readonly verdict: 'PASS' | 'FAIL';
  readonly buildArtifactPath: string;
  readonly runtimeBriefPath: string;
  readonly qaReportPath: string;
  readonly ticketsPath?: string;
  readonly tickets: readonly QaTicket[];
}

export interface ProductStageArtifact {
  readonly stage: ProductFactoryStage;
  readonly cycle: number;
  readonly model: ExecutionModelTier;
  readonly artifactPath: string;
  readonly completedAt: string;
}

export interface ProductRunState {
  readonly projectId: string;
  readonly productName: string;
  readonly ideaBrief: string;
  readonly status: ProductFactoryStatus;
  readonly currentStage: ProductFactoryStage;
  readonly qaCycle: number;
  readonly stageModels: ProductFactoryStageModels;
  readonly artifacts: readonly ProductStageArtifact[];
  readonly qaCycles: readonly QaCycleRecord[];
  readonly releaseSignoffPath?: string;
  readonly stopReason?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function isProductFactoryStage(value: unknown): value is ProductFactoryStage {
  return PRODUCT_FACTORY_STAGES.some((item) => item === value);
}

export function isQaLayer(value: unknown): value is QaLayer {
  return QA_LAYERS.some((item) => item === value);
}

export function isQaTicketSeverity(value: unknown): value is QaTicketSeverity {
  return QA_TICKET_SEVERITIES.some((item) => item === value);
}

export interface CreateProductRunRequest {
  readonly projectId: string;
  readonly productName: string;
  readonly ideaBrief: string;
  readonly stageModels: ProductFactoryStageModels;
  readonly createdAt?: string;
}

export interface ExecuteProductRunRequest {
  readonly evaluatedAt?: string;
}

export interface ProductArtifactView {
  readonly projectId: string;
  readonly artifactPath: string;
  readonly content: string;
}

interface ProductFactoryEventBase {
  readonly projectId: string;
  readonly timestamp: string;
}

export type ProductFactoryStreamEvent =
  | (ProductFactoryEventBase & { readonly kind: 'run-created' })
  | (ProductFactoryEventBase & { readonly kind: 'stage-started'; readonly stage: ProductFactoryStage; readonly cycle: number })
  | (ProductFactoryEventBase & {
      readonly kind: 'stage-delta';
      readonly stage: ProductFactoryStage;
      readonly cycle: number;
      readonly delta: string;
    })
  | (ProductFactoryEventBase & { readonly kind: 'stage-completed'; readonly stage: ProductFactoryStage; readonly cycle: number })
  | (ProductFactoryEventBase & { readonly kind: 'qa-cycle-completed'; readonly cycle: number; readonly verdict: 'PASS' | 'FAIL' })
  | (ProductFactoryEventBase & { readonly kind: 'quota-paused' })
  | (ProductFactoryEventBase & { readonly kind: 'escalated-blocked' })
  | (ProductFactoryEventBase & { readonly kind: 'aborted' })
  | (ProductFactoryEventBase & { readonly kind: 'released' })
  | (ProductFactoryEventBase & { readonly kind: 'error'; readonly message: string });

export function isProductFactoryTerminalStatus(status: ProductFactoryStatus): boolean {
  return status === 'released' || status === 'escalated-blocked' || status === 'aborted' || status === 'paused-quota';
}
