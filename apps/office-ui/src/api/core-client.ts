import type {
  BlockingAlertPayload,
  CreateMeetingRequest,
  FounderProfileBundle,
  IcmDepartmentInfo,
  IcmDocumentType,
  MeetingSessionView,
  PostMeetingTurnRequest,
  RunAutonomousMeetingRequest,
} from '@jarvis/shared';
import { CoreApiError, coreErrorFromBody } from './core-error.js';
import { readCoreUrl } from './core-url.js';
import { readAlerts, readDepartments, readDocument, readFounderProfile, readHealth } from './read-extra.js';
import { readSession, readSessions } from './read-session.js';

export async function getHealth(): Promise<{ readonly status: 'ok' }> {
  return readHealth(await requestJson('GET', '/health'));
}

export async function getBlockingAlerts(): Promise<readonly BlockingAlertPayload[]> {
  return readAlerts(await requestJson('GET', '/alerts/blocking'));
}

export async function getDepartments(signal?: AbortSignal): Promise<readonly IcmDepartmentInfo[]> {
  return readDepartments(await requestJson('GET', '/icm/departments', undefined, signal));
}

export async function getFounderProfile(signal?: AbortSignal): Promise<FounderProfileBundle> {
  return readFounderProfile(await requestJson('GET', '/icm/founder-profile', undefined, signal));
}

export async function getDepartmentDoc(
  departmentId: string,
  docType: IcmDocumentType,
  signal?: AbortSignal,
): Promise<{ readonly docType: IcmDocumentType; readonly body: string }> {
  const path = `/icm/departments/${encodeURIComponent(departmentId)}/doc/${encodeURIComponent(docType)}`;
  return readDocument(await requestJson('GET', path, undefined, signal));
}

export async function listMeetings(): Promise<readonly MeetingSessionView[]> {
  return readSessions(await requestJson('GET', '/meetings'));
}

export async function getMeeting(sessionId: string): Promise<MeetingSessionView> {
  return readSession(await requestJson('GET', meetingPath(sessionId)));
}

export async function createMeeting(body: CreateMeetingRequest): Promise<MeetingSessionView> {
  return readSession(await requestJson('POST', '/meetings', body));
}

export async function postFounderTurn(sessionId: string, body: PostMeetingTurnRequest): Promise<MeetingSessionView> {
  return readSession(await requestJson('POST', `${meetingPath(sessionId)}/turns`, body));
}

export async function runAutonomousMeeting(
  sessionId: string,
  body: RunAutonomousMeetingRequest,
): Promise<MeetingSessionView> {
  return readSession(await requestJson('POST', `${meetingPath(sessionId)}/run-autonomous`, body));
}

export async function finalizeMeeting(sessionId: string): Promise<MeetingSessionView> {
  return readSession(await requestJson('POST', `${meetingPath(sessionId)}/finalize`));
}

export async function requestJson(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${readCoreUrl()}${path}`, {
      method,
      signal,
      headers: body === undefined ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error: unknown) {
    if (isAbortError(error)) throw error;
    throw new CoreApiError(0, 'Control Plane is unreachable.');
  }
  const text = await response.text();
  if (!response.ok) throw coreErrorFromBody(response.status, text);
  if (text.trim() === '') throw new CoreApiError(response.status, 'Control Plane returned an empty body.');
  return parseJsonBody(text, response.status);
}

function parseJsonBody(text: string, status: number): unknown {
  try {
    return parseJson(text);
  } catch {
    throw new CoreApiError(status, 'Control Plane returned unreadable JSON.');
  }
}

function parseJson(text: string): unknown {
  return JSON.parse(text);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function meetingPath(sessionId: string): string {
  return `/meetings/${encodeURIComponent(sessionId)}`;
}
