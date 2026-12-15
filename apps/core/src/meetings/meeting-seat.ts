import type { MeetingSeatConfig, MeetingSessionView, MeetingSpeakerKind } from '@jarvis/shared';
import { readMeetingText } from './meeting-execute.js';
import type { SeatContext } from './meeting-context.js';
import type { MeetingTurnDeps } from './meeting.deps.js';
import { buildMeetingSeatPrompt } from './meeting.prompts.js';

export async function runMeetingSeat(
  deps: MeetingTurnDeps,
  session: MeetingSessionView,
  seat: MeetingSeatConfig,
  speaker: MeetingSpeakerKind,
  openingMessage: string,
  context: SeatContext,
  evaluatedAt: string,
  turn: number,
  signal?: AbortSignal,
): Promise<void> {
  const prompt = buildMeetingSeatPrompt({
    topic: session.topic,
    role: seat.role,
    directive: seat.directive,
    turn,
    speaker,
    openingMessage,
    latestChairSynthesis: context.latestChairSynthesis,
    earlierFalsifiers: context.earlierFalsifiers,
  });
  deps.hub.publish({
    kind: 'seat-started',
    sessionId: session.sessionId,
    timestamp: evaluatedAt,
    turn,
    seatId: seat.seatId,
  });
  const content = await readMeetingText(
    deps.executor,
    {
      departmentId: seat.departmentId,
      model: seat.model,
      taskRef: `meeting:${session.sessionId}:t${turn}:${seat.seatId}`,
      prompt,
      signal,
    },
    (delta) => {
      deps.hub.publish({
        kind: 'seat-delta',
        sessionId: session.sessionId,
        timestamp: evaluatedAt,
        turn,
        seatId: seat.seatId,
        delta,
      });
    },
  );
  await deps.disk.writeSeatReply(session.sessionId, turn, seat.seatId, content);
  deps.hub.publish({
    kind: 'seat-completed',
    sessionId: session.sessionId,
    timestamp: evaluatedAt,
    turn,
    seatId: seat.seatId,
  });
}
