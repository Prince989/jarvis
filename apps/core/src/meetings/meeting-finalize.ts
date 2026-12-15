import type { MeetingSessionView } from '@jarvis/shared';
import { MeetingEventsHub } from './meeting-events.hub.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MeetingConflictError } from './meeting.errors.js';
import { renderMeetingImplementMarkdown } from './meeting.implement.js';

export async function writeFinalizedSession(
  disk: MeetingDiskStore,
  hub: MeetingEventsHub,
  session: MeetingSessionView,
  updatedAt: string,
): Promise<MeetingSessionView> {
  const last = session.turns[session.turns.length - 1];
  if (last === undefined || session.turns.some((turn) => turn.falsifiers.length === 0)) {
    throw new MeetingConflictError('Meeting has no completed turn.');
  }
  const implementPath = await disk.writeImplement(
    session.sessionId,
    renderMeetingImplementMarkdown({
      sessionId: session.sessionId,
      mode: session.mode,
      departmentId: session.departmentId,
      convener: session.convener,
      trigger: session.trigger,
      triggerReason: session.triggerReason,
      topic: session.topic,
      turns: session.turns,
      finalSynthesis: last.chairSynthesis,
    }),
  );
  const finalized: MeetingSessionView = {
    ...session,
    status: 'finalized',
    implementPath,
    updatedAt,
  };
  await disk.writeSession(finalized);
  hub.publish({ kind: 'finalized', sessionId: session.sessionId, timestamp: updatedAt });
  return finalized;
}
