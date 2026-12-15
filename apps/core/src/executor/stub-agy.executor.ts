import { Injectable } from '@nestjs/common';
import {
  SHIADATA_POLICY,
  isDepartmentId,
  isExecutionModelTier,
  type AgyExecutor,
  type AgyRunRequest,
  type AgyStreamEvent,
} from '@jarvis/shared';
import { ShiadataPolicyViolationError } from '../quota/quota.errors.js';

@Injectable()
export class StubAgyExecutor implements AgyExecutor {
  private readonly scripts: AgyStreamEvent[][] = [];

  enqueue(script: readonly AgyStreamEvent[]): void {
    this.scripts.push([...script]);
  }

  async *run(request: AgyRunRequest): AsyncIterable<AgyStreamEvent> {
    assertRequest(request);
    const signal = request.signal;
    if (isAborted(signal)) {
      yield abortEvent(signal);
      return;
    }
    const script = this.scripts.shift() ?? defaultScript(request);
    for (const event of script) {
      if (isAborted(signal)) {
        yield abortEvent(signal);
        return;
      }
      yield event;
      if (event.kind === 'end' || event.kind === 'error') {
        return;
      }
    }
  }
}

function assertRequest(request: AgyRunRequest): void {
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

function isAborted(signal: AbortSignal | undefined): signal is AbortSignal {
  return signal !== undefined && signal.aborted;
}

function abortEvent(signal: AbortSignal): AgyStreamEvent {
  return { kind: 'error', message: abortMessage(signal.reason) };
}

function abortMessage(reason: unknown): string {
  if (typeof reason === 'string' && reason.trim() !== '') {
    return reason;
  }
  if (reason instanceof Error && reason.message.trim() !== '') {
    return reason.message;
  }
  return 'Run aborted.';
}

function defaultScript(request: AgyRunRequest): readonly AgyStreamEvent[] {
  return [
    { kind: 'data', data: `stub:${request.departmentId}:${request.model}:${request.taskRef}` },
    { kind: 'end', exitCode: 0 },
  ];
}
