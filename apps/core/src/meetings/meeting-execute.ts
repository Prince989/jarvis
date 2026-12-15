import type { AgyExecutor, AgyRunRequest } from '@jarvis/shared';
import { MeetingProtocolError } from './meeting.errors.js';

export async function readMeetingText(
  executor: AgyExecutor,
  request: AgyRunRequest,
  onDelta: (delta: string) => void,
): Promise<string> {
  if (request.signal?.aborted) {
    throw new MeetingProtocolError('Meeting turn aborted.');
  }
  const chunks: string[] = [];
  let sawEnd = false;
  try {
    for await (const event of executor.run(request)) {
      if (event.kind === 'data') {
        chunks.push(event.data);
        onDelta(event.data);
        continue;
      }
      if (event.kind === 'error') {
        if (request.signal?.aborted) {
          throw new MeetingProtocolError('Meeting turn aborted.');
        }
        throw new MeetingProtocolError(event.message);
      }
      if (event.exitCode !== 0) {
        throw new MeetingProtocolError(`Meeting executor exited with code ${event.exitCode}.`);
      }
      sawEnd = true;
      break;
    }
  } catch (error: unknown) {
    if (error instanceof MeetingProtocolError) throw error;
    if (request.signal?.aborted) {
      throw new MeetingProtocolError('Meeting turn aborted.');
    }
    throw error;
  }
  if (!sawEnd) {
    throw new MeetingProtocolError('Meeting executor ended without an end event.');
  }
  return chunks.join('');
}
