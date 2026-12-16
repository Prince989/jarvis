import type { AgyExecutor, AgyRunRequest } from '@jarvis/shared';
import { ProductFactoryExecutionError, ProductFactoryProtocolError } from './product-factory.errors.js';

export async function readProductText(
  executor: AgyExecutor,
  request: AgyRunRequest,
  onDelta?: (chunk: string) => void,
): Promise<string> {
  if (request.signal?.aborted) {
    throw new ProductFactoryProtocolError('Product run aborted.');
  }
  const chunks: string[] = [];
  let sawEnd = false;
  try {
    for await (const event of executor.run(request)) {
      if (event.kind === 'data') {
        chunks.push(event.data);
        onDelta?.(event.data);
        continue;
      }
      if (event.kind === 'error') {
        if (request.signal?.aborted) throw new ProductFactoryProtocolError('Product run aborted.');
        throw new ProductFactoryExecutionError(event.message);
      }
      if (event.exitCode !== 0) {
        throw new ProductFactoryExecutionError(`Product executor exited with code ${event.exitCode}.`);
      }
      sawEnd = true;
      break;
    }
  } catch (error: unknown) {
    if (error instanceof ProductFactoryProtocolError || error instanceof ProductFactoryExecutionError) throw error;
    if (request.signal?.aborted) throw new ProductFactoryProtocolError('Product run aborted.');
    throw error;
  }
  if (!sawEnd) throw new ProductFactoryExecutionError('Product executor ended without an end event.');
  return chunks.join('');
}
