import {
  isQaLayer,
  isQaTicketSeverity,
  PRODUCT_FACTORY_STAGES,
  type ProductArtifactView,
  type ProductFactoryStage,
  type ProductFactoryStageModels,
  type ProductFactoryStatus,
  type ProductRunState,
  type ProductStageArtifact,
  type QaCycleRecord,
  type QaTicket,
} from '@jarvis/shared';
import { CoreApiError } from './core-error.js';
import { readList, readModel, readOptional, readRecord, readString } from './read-fields.js';

const STATUSES = ['created', 'running', 'paused-quota', 'escalated-blocked', 'aborted', 'released'] as const;

export function readProductRuns(value: unknown): readonly ProductRunState[] {
  return readList(value, 'product runs').map(readProductRun);
}

export function readProductRun(value: unknown): ProductRunState {
  const record = readRecord(value, 'product run');
  const state: ProductRunState = {
    projectId: readString(record.projectId, 'projectId'),
    productName: readString(record.productName, 'productName'),
    ideaBrief: readString(record.ideaBrief, 'ideaBrief'),
    status: readFactoryStatus(record.status),
    currentStage: readFactoryStage(record.currentStage),
    qaCycle: readCount(record.qaCycle, 'qaCycle'),
    stageModels: readModels(record.stageModels),
    artifacts: readList(record.artifacts, 'artifacts').map(readArtifact),
    qaCycles: readList(record.qaCycles, 'qaCycles').map(readQaCycle),
    createdAt: readString(record.createdAt, 'createdAt'),
    updatedAt: readString(record.updatedAt, 'updatedAt'),
  };
  const releaseSignoffPath = readOptional(record.releaseSignoffPath, 'releaseSignoffPath');
  const stopReason = readOptional(record.stopReason, 'stopReason');
  return {
    ...state,
    ...(releaseSignoffPath === undefined ? {} : { releaseSignoffPath }),
    ...(stopReason === undefined ? {} : { stopReason }),
  };
}

export function readProductArtifact(value: unknown): ProductArtifactView {
  const record = readRecord(value, 'artifact');
  return {
    projectId: readString(record.projectId, 'projectId'),
    artifactPath: readString(record.artifactPath, 'artifactPath'),
    content: readBody(record.content),
  };
}

function readModels(value: unknown): ProductFactoryStageModels {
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

function readArtifact(value: unknown): ProductStageArtifact {
  const record = readRecord(value, 'artifact');
  return {
    stage: readFactoryStage(record.stage),
    cycle: readCount(record.cycle, 'cycle'),
    model: readModel(record.model, 'model'),
    artifactPath: readString(record.artifactPath, 'artifactPath'),
    completedAt: readString(record.completedAt, 'completedAt'),
  };
}

function readQaCycle(value: unknown): QaCycleRecord {
  const record = readRecord(value, 'qa cycle');
  const verdict = record.verdict === 'PASS' || record.verdict === 'FAIL' ? record.verdict : undefined;
  if (verdict === undefined) throw unreadable('verdict');
  const cycle: QaCycleRecord = {
    cycle: readCount(record.cycle, 'cycle'),
    verdict,
    buildArtifactPath: readString(record.buildArtifactPath, 'buildArtifactPath'),
    runtimeBriefPath: readString(record.runtimeBriefPath, 'runtimeBriefPath'),
    qaReportPath: readString(record.qaReportPath, 'qaReportPath'),
    tickets: readList(record.tickets, 'tickets').map(readTicket),
  };
  const ticketsPath = readOptional(record.ticketsPath, 'ticketsPath');
  return ticketsPath === undefined ? cycle : { ...cycle, ticketsPath };
}

function readTicket(value: unknown): QaTicket {
  const record = readRecord(value, 'ticket');
  if (!isQaTicketSeverity(record.severity) || !isQaLayer(record.layer)) throw unreadable('ticket');
  const steps = readList(record.reproSteps, 'reproSteps').map((step) => readString(step, 'reproSteps'));
  return {
    ticketId: readString(record.ticketId, 'ticketId'),
    cycle: readCount(record.cycle, 'cycle'),
    severity: record.severity,
    layer: record.layer,
    title: readString(record.title, 'title'),
    reproSteps: steps,
    expected: readString(record.expected, 'expected'),
    actual: readString(record.actual, 'actual'),
    evidenceRef: readString(record.evidenceRef, 'evidenceRef'),
  };
}

function readFactoryStatus(value: unknown): ProductFactoryStatus {
  const found = STATUSES.find((item) => item === value);
  if (found === undefined) throw unreadable('status');
  return found;
}

function readFactoryStage(value: unknown): ProductFactoryStage {
  const found = PRODUCT_FACTORY_STAGES.find((item) => item === value);
  if (found === undefined) throw unreadable('stage');
  return found;
}

function readCount(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) throw unreadable(label);
  return value;
}

function readBody(value: unknown): string {
  if (typeof value !== 'string') throw unreadable('content');
  return value;
}

function unreadable(label: string): CoreApiError {
  return new CoreApiError(200, `${label} was unreadable.`);
}
