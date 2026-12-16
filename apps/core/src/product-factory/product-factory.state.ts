import {
  isExecutionModelTier,
  isProductFactoryStage,
  isQaLayer,
  isQaTicketSeverity,
  type ExecutionModelTier,
  type ProductFactoryStage,
  type ProductFactoryStageModels,
  type ProductFactoryStatus,
  type ProductRunState,
  type ProductStageArtifact,
  type QaCycleRecord,
  type QaTicket,
} from '@jarvis/shared';
import { ProductFactoryProtocolError } from './product-factory.errors.js';

const STATUSES: readonly ProductFactoryStatus[] = [
  'created',
  'running',
  'paused-quota',
  'escalated-blocked',
  'aborted',
  'released',
];

export function parseProductRunState(raw: string): ProductRunState {
  const record = readRecord(parseJson(raw), 'state');
  const state: ProductRunState = {
    projectId: readString(record.projectId, 'projectId'),
    productName: readString(record.productName, 'productName'),
    ideaBrief: readString(record.ideaBrief, 'ideaBrief'),
    status: readStatus(record.status),
    currentStage: readStage(record.currentStage),
    qaCycle: readCycle(record.qaCycle),
    stageModels: readModels(record.stageModels),
    artifacts: readList(record.artifacts, 'artifacts').map(readArtifact),
    qaCycles: readList(record.qaCycles, 'qaCycles').map(readCycleRecord),
    createdAt: readString(record.createdAt, 'createdAt'),
    updatedAt: readString(record.updatedAt, 'updatedAt'),
  };
  const releaseSignoffPath = optionalText(record.releaseSignoffPath, 'releaseSignoffPath');
  const stopReason = optionalText(record.stopReason, 'stopReason');
  return {
    ...state,
    ...(releaseSignoffPath === undefined ? {} : { releaseSignoffPath }),
    ...(stopReason === undefined ? {} : { stopReason }),
  };
}

function readModels(value: unknown): ProductFactoryStageModels {
  const record = readRecord(value, 'stageModels');
  return {
    '01_product': readModel(record['01_product']),
    '02_architecture': readModel(record['02_architecture']),
    '03_design': readModel(record['03_design']),
    '04_build': readModel(record['04_build']),
    '05_qa': readModel(record['05_qa']),
    '06_release': readModel(record['06_release']),
  };
}

function readArtifact(value: unknown): ProductStageArtifact {
  const record = readRecord(value, 'artifact');
  return {
    stage: readStage(record.stage),
    cycle: readCycle(record.cycle),
    model: readModel(record.model),
    artifactPath: readString(record.artifactPath, 'artifactPath'),
    completedAt: readString(record.completedAt, 'completedAt'),
  };
}

function readCycleRecord(value: unknown): QaCycleRecord {
  const record = readRecord(value, 'qa cycle');
  const verdict = record.verdict === 'PASS' || record.verdict === 'FAIL' ? record.verdict : undefined;
  if (verdict === undefined) throw new ProductFactoryProtocolError('qa cycle was unreadable.');
  const cycle: QaCycleRecord = {
    cycle: readCycle(record.cycle),
    verdict,
    buildArtifactPath: readString(record.buildArtifactPath, 'buildArtifactPath'),
    runtimeBriefPath: readString(record.runtimeBriefPath, 'runtimeBriefPath'),
    qaReportPath: readString(record.qaReportPath, 'qaReportPath'),
    tickets: readList(record.tickets, 'tickets').map(readTicket),
  };
  const ticketsPath = optionalText(record.ticketsPath, 'ticketsPath');
  return ticketsPath === undefined ? cycle : { ...cycle, ticketsPath };
}

function readTicket(value: unknown): QaTicket {
  const record = readRecord(value, 'ticket');
  if (!isQaTicketSeverity(record.severity) || !isQaLayer(record.layer)) {
    throw new ProductFactoryProtocolError('ticket was unreadable.');
  }
  return {
    ticketId: readString(record.ticketId, 'ticketId'),
    cycle: readCycle(record.cycle),
    severity: record.severity,
    layer: record.layer,
    title: readString(record.title, 'title'),
    reproSteps: readList(record.reproSteps, 'reproSteps').map((item) => readString(item, 'reproSteps')),
    expected: readString(record.expected, 'expected'),
    actual: readString(record.actual, 'actual'),
    evidenceRef: readString(record.evidenceRef, 'evidenceRef'),
  };
}

function readModel(value: unknown): ExecutionModelTier {
  if (!isExecutionModelTier(value)) throw new ProductFactoryProtocolError('stage model was unreadable.');
  return value;
}

function readStage(value: unknown): ProductFactoryStage {
  if (!isProductFactoryStage(value)) throw new ProductFactoryProtocolError('stage was unreadable.');
  return value;
}

function readStatus(value: unknown): ProductFactoryStatus {
  const found = STATUSES.find((item) => item === value);
  if (found === undefined) throw new ProductFactoryProtocolError('status was unreadable.');
  return found;
}

function readCycle(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ProductFactoryProtocolError('cycle was unreadable.');
  }
  return value;
}

function readList(value: unknown, label: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new ProductFactoryProtocolError(`${label} was unreadable.`);
  return value;
}

function readString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ProductFactoryProtocolError(`${label} was unreadable.`);
  }
  return value;
}

function optionalText(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  return readString(value, label);
}

function readRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ProductFactoryProtocolError(`${label} was unreadable.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new ProductFactoryProtocolError('state was unreadable.');
  }
}
