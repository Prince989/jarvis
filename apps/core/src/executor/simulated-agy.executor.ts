import { Injectable } from '@nestjs/common';
import type { AgyExecutor, AgyRunRequest, AgyStreamEvent } from '@jarvis/shared';
import { assertSimRequest, simAbortEvent } from './simulated-agy.guard.js';
import { chunkText, renderSimulatedOutput } from './simulated-agy.script.js';

const CHUNK_DELAY_MS = 25;

@Injectable()
export class SimulatedAgyExecutor implements AgyExecutor {
  async *run(request: AgyRunRequest): AsyncIterable<AgyStreamEvent> {
    assertSimRequest(request);
    if (request.signal?.aborted) {
      yield simAbortEvent(request.signal);
      return;
    }
    const pieces = chunkText(renderSimulatedOutput(request.taskRef, request.prompt));
    for (const piece of pieces) {
      if (request.signal?.aborted) {
        yield simAbortEvent(request.signal);
        return;
      }
      await sleepWithAbort(CHUNK_DELAY_MS, request.signal);
      if (request.signal?.aborted) {
        yield simAbortEvent(request.signal);
        return;
      }
      yield { kind: 'data', data: piece };
    }
    if (request.signal?.aborted) {
      yield simAbortEvent(request.signal);
      return;
    }
    yield { kind: 'end', exitCode: 0 };
  }
}

function sleepWithAbort(ms: number, signal: AbortSignal | undefined): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    if (signal?.aborted) {
      finish();
      return;
    }
    signal?.addEventListener('abort', finish, { once: true });
  });
}
