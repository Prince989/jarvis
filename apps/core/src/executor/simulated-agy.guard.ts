import {
  SHIADATA_POLICY,
  isDepartmentId,
  isExecutionModelTier,
  type AgyRunRequest,
  type AgyStreamEvent,
} from '@jarvis/shared';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';

export function assertSimRequest(request: AgyRunRequest): void {
  if (typeof request.departmentId !== 'string' || !isDepartmentId(request.departmentId)) {
    throw new Error(`Invalid department: ${String(request.departmentId)}.`);
  }
  if (request.departmentId === 'shiadata' && request.model !== SHIADATA_POLICY.model) {
    throw new ShiadataPolicyViolationError(String(request.model));
  }
  if (!isExecutionModelTier(request.model)) {
    throw new Error(`Invalid execution model: ${String(request.model)}.`);
  }
  if (typeof request.prompt !== 'string' || request.prompt.trim() === '') {
    throw new Error('Executor prompt is empty.');
  }
}

export function simAbortEvent(signal: AbortSignal): AgyStreamEvent {
  return { kind: 'error', message: abortMessage(signal.reason) };
}

function abortMessage(reason: unknown): string {
  if (typeof reason === 'string' && reason.trim() !== '') return reason;
  if (reason instanceof Error && reason.message.trim() !== '') return reason.message;
  return 'Run aborted.';
}
