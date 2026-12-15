import type { AgyExecutor, AgyRunRequest } from '@jarvis/shared';
import { CouncilExecutionError } from './council.errors.js';

export type ExecutorText = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'aborted' };

export async function readExecutorText(executor: AgyExecutor, request: AgyRunRequest): Promise<ExecutorText> {
  if (request.signal?.aborted) {
    return { kind: 'aborted' };
  }
  const chunks: string[] = [];
  let sawEnd = false;
  try {
    for await (const event of executor.run(request)) {
      if (event.kind === 'data') {
        chunks.push(event.data);
        continue;
      }
      if (event.kind === 'error') {
        if (request.signal?.aborted) {
          return { kind: 'aborted' };
        }
        throw new CouncilExecutionError(event.message);
      }
      if (event.exitCode !== 0) {
        throw new CouncilExecutionError(`Council executor exited with code ${event.exitCode}.`);
      }
      sawEnd = true;
      break;
    }
  } catch (error: unknown) {
    if (request.signal?.aborted) {
      return { kind: 'aborted' };
    }
    throw error;
  }
  if (!sawEnd) {
    if (request.signal?.aborted) {
      return { kind: 'aborted' };
    }
    throw new CouncilExecutionError('Council executor ended without an end event.');
  }
  return { kind: 'text', text: chunks.join('') };
}

export async function readCouncilPrompt(
  executor: AgyExecutor,
  request: Pick<AgyRunRequest, 'departmentId' | 'signal'>,
  model: AgyRunRequest['model'],
  taskRef: string,
  prompt: string,
): Promise<string | undefined> {
  const text = await readExecutorText(executor, {
    departmentId: request.departmentId,
    model,
    taskRef,
    prompt,
    signal: request.signal,
  });
  return text.kind === 'aborted' ? undefined : text.text;
}
