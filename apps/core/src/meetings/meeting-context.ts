import type { MeetingSessionView } from '@jarvis/shared';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MeetingProtocolError } from './meeting.errors.js';

export interface SeatContext {
  readonly latestChairSynthesis?: string;
  readonly earlierFalsifiers: readonly string[];
}

export async function loadSeatContext(
  disk: MeetingDiskStore,
  session: MeetingSessionView,
  turn: number,
): Promise<SeatContext> {
  if (turn <= 1) return { earlierFalsifiers: [] };
  const latestChairSynthesis = await disk.readChairSynthesis(session.sessionId, turn - 1);
  const earlierFalsifiers: string[] = [];
  for (let previous = 1; previous <= turn - 2; previous += 1) {
    const record = session.turns[previous - 1];
    if (record === undefined) {
      throw new MeetingProtocolError('Prior chair synthesis is missing.');
    }
    earlierFalsifiers.push(...record.falsifiers);
  }
  return { latestChairSynthesis, earlierFalsifiers };
}
