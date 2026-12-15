import {
  BLOCKING_ALERT_CHANNELS,
  isDepartmentId,
  isIcmDocumentType,
  type BlockingAlertPayload,
  type FounderProfileBundle,
  type IcmDepartmentInfo,
  type IcmDocumentType,
} from '@jarvis/shared';
import { CoreApiError } from './core-error.js';
import { isRecord, readList, readString } from './read-fields.js';

export function readAlerts(value: unknown): readonly BlockingAlertPayload[] {
  return readList(value, 'alerts').map(readAlert);
}

export function readDepartments(value: unknown): readonly IcmDepartmentInfo[] {
  return readList(value, 'departments').map(readDepartmentInfo);
}

export function readFounderProfile(value: unknown): FounderProfileBundle {
  const record = isRecord(value) ? value : undefined;
  if (record === undefined) throw new CoreApiError(200, 'founder profile was unreadable.');
  return {
    styleAndValues: readString(record.styleAndValues, 'styleAndValues'),
    learnedPreferences: readString(record.learnedPreferences, 'learnedPreferences'),
    weeklyPulse: readString(record.weeklyPulse, 'weeklyPulse'),
  };
}

export function readDocument(value: unknown): { readonly docType: IcmDocumentType; readonly body: string } {
  if (!isRecord(value) || typeof value.docType !== 'string' || !isIcmDocumentType(value.docType)) {
    throw new CoreApiError(200, 'document was unreadable.');
  }
  return { docType: value.docType, body: readString(value.body, 'body') };
}

export function readHealth(value: unknown): { readonly status: 'ok' } {
  if (!isRecord(value) || value.status !== 'ok') throw new CoreApiError(200, 'health was unreadable.');
  return { status: 'ok' };
}

function readAlert(value: unknown): BlockingAlertPayload {
  if (!isRecord(value) || value.severity !== 'blocking') throw new CoreApiError(200, 'alert was unreadable.');
  if (typeof value.departmentId !== 'string' || !isDepartmentId(value.departmentId)) {
    throw new CoreApiError(200, 'alert was unreadable.');
  }
  if (!sameChannels(value.channels)) throw new CoreApiError(200, 'alert was unreadable.');
  const alert: BlockingAlertPayload = {
    severity: 'blocking',
    departmentId: value.departmentId,
    cause: readString(value.cause, 'cause'),
    channels: BLOCKING_ALERT_CHANNELS,
    occurredAt: readString(value.occurredAt, 'occurredAt'),
  };
  if (value.deepLink === undefined) return alert;
  return { ...alert, deepLink: readString(value.deepLink, 'deepLink') };
}

function readDepartmentInfo(value: unknown): IcmDepartmentInfo {
  if (!isRecord(value) || typeof value.id !== 'string' || !isDepartmentId(value.id)) {
    throw new CoreApiError(200, 'department was unreadable.');
  }
  return { id: value.id, path: readString(value.path, 'path') };
}

function sameChannels(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== BLOCKING_ALERT_CHANNELS.length) return false;
  return BLOCKING_ALERT_CHANNELS.every((channel, index) => value[index] === channel);
}
