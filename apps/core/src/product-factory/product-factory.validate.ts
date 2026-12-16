import {
  isExecutionModelTier,
  type CreateProductRunRequest,
  type ExecuteProductRunRequest,
  type ExecutionModelTier,
  type ProductFactoryStageModels,
  type StartProductRunRequest,
} from '@jarvis/shared';
import { ProductFactoryValidationError } from './product-factory.errors.js';
import { assertSafeProductId } from './product-factory.ids.js';

export function validateStartProductRun(body: unknown): StartProductRunRequest {
  const record = readRecord(body, 'Product run');
  const signal = readSignal(record.signal);
  const request: StartProductRunRequest = {
    projectId: assertSafeProductId(record.projectId, 'projectId'),
    productName: readText(record.productName, 'productName'),
    ideaBrief: readText(record.ideaBrief, 'ideaBrief'),
    evaluatedAt: readText(record.evaluatedAt, 'evaluatedAt'),
    stageModels: readStageModels(record.stageModels),
  };
  return signal === undefined ? request : { ...request, signal };
}

export function validateCreateProductRun(body: unknown): CreateProductRunRequest {
  const record = readRecord(body, 'Product run');
  const createdAt = record.createdAt === undefined ? undefined : readText(record.createdAt, 'createdAt');
  const request: CreateProductRunRequest = {
    projectId: assertSafeProductId(record.projectId, 'projectId'),
    productName: readText(record.productName, 'productName'),
    ideaBrief: readText(record.ideaBrief, 'ideaBrief'),
    stageModels: readStageModels(record.stageModels),
  };
  return createdAt === undefined ? request : { ...request, createdAt };
}

export function validateExecuteProductRun(body: unknown): ExecuteProductRunRequest {
  if (body === undefined) return {};
  const record = readRecord(body, 'Product run');
  if (record.evaluatedAt === undefined) return {};
  return { evaluatedAt: readText(record.evaluatedAt, 'evaluatedAt') };
}

function readStageModels(value: unknown): ProductFactoryStageModels {
  const record = readRecord(value, 'stageModels');
  return {
    '01_product': readModel(record['01_product'], '01_product'),
    '02_architecture': readModel(record['02_architecture'], '02_architecture'),
    '03_design': readModel(record['03_design'], '03_design'),
    '04_build': readModel(record['04_build'], '04_build'),
    '05_qa': readModel(record['05_qa'], '05_qa'),
    '06_release': readModel(record['06_release'], '06_release'),
  };
}

function readModel(value: unknown, stage: string): ExecutionModelTier {
  if (!isExecutionModelTier(value)) {
    throw new ProductFactoryValidationError(`Invalid stage model: ${stage}.`);
  }
  return value;
}

function readSignal(value: unknown): AbortSignal | undefined {
  if (value === undefined) return undefined;
  if (value instanceof AbortSignal) return value;
  throw new ProductFactoryValidationError('Invalid signal.');
}

function readText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ProductFactoryValidationError(`${label} is required.`);
  }
  return value;
}

function readRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new ProductFactoryValidationError(`${label} was unreadable.`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
