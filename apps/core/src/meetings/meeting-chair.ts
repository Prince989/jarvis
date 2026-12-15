import type { MeetingSeatReply, MeetingSessionView, MeetingSpeakerKind, MeetingTurnRecord } from '@jarvis/shared';
import { readMeetingText } from './meeting-execute.js';
import { parseChairSynthesis } from './meeting-chair.parse.js';
import type { MeetingTurnDeps } from './meeting.deps.js';
import { MeetingProtocolError } from './meeting.errors.js';
import { buildChairPrompt } from './meeting.prompts.js';

export async function finishMeetingChair(
  deps: MeetingTurnDeps,
  session: MeetingSessionView,
  speaker: MeetingSpeakerKind,
  openingMessage: string,
  evaluatedAt: string,
  turn: number,
  signal?: AbortSignal,
): Promise<MeetingSessionView> {
  const artifacts = await deps.disk.readTurnSeatReplies(
    session.sessionId,
    turn,
    session.seats.map((seat) => seat.seatId),
  );
  const prompt = buildChairPrompt({
    topic: session.topic,
    mode: session.mode,
    turn,
    speaker,
    openingMessage,
    replies: artifacts.map((artifact) => ({
      seatId: artifact.seatId,
      role: session.seats.find((seat) => seat.seatId === artifact.seatId)?.role ?? artifact.seatId,
      body: artifact.body,
    })),
  });
  deps.hub.publish({ kind: 'chair-started', sessionId: session.sessionId, timestamp: evaluatedAt, turn });
  const chairSynthesis = await readMeetingText(
    deps.executor,
    {
      departmentId: session.chair.departmentId,
      model: session.chair.model,
      taskRef: `meeting:${session.sessionId}:t${turn}:chair`,
      prompt,
      signal,
    },
    (delta) => {
      deps.hub.publish({
        kind: 'chair-delta',
        sessionId: session.sessionId,
        timestamp: evaluatedAt,
        turn,
        delta,
      });
    },
  );
  const parsed = parseChairSynthesis(chairSynthesis, session.mode);
  const synthesisArtifactPath = await deps.disk.writeChairSynthesis(session.sessionId, turn, chairSynthesis);
  deps.hub.publish({ kind: 'chair-completed', sessionId: session.sessionId, timestamp: evaluatedAt, turn });
  const record: MeetingTurnRecord = {
    turn,
    speaker,
    openingMessage,
    seatReplies: recordedReplies(session, artifacts),
    chairSynthesis,
    synthesisArtifactPath,
    falsifiers: parsed.falsifiers,
    teamBriefings: parsed.teamBriefings,
    questionsForFounder: parsed.questionsForFounder,
    blockingEscalations: parsed.blockingEscalations,
    consensusReached: parsed.consensusReached,
    createdAt: evaluatedAt,
  };
  const awaiting: MeetingSessionView = {
    ...session,
    status: 'awaiting-founder',
    turns: [...session.turns, record],
    updatedAt: evaluatedAt,
  };
  await deps.disk.writeSession(awaiting);
  deps.hub.publish({
    kind: 'round-completed',
    sessionId: session.sessionId,
    timestamp: evaluatedAt,
    turn,
    consensusReached: parsed.consensusReached,
  });
  deps.hub.publish({ kind: 'awaiting-founder', sessionId: session.sessionId, timestamp: evaluatedAt, turn });
  return awaiting;
}

function recordedReplies(
  session: MeetingSessionView,
  artifacts: readonly { readonly seatId: string; readonly body: string; readonly artifactPath: string }[],
): readonly MeetingSeatReply[] {
  return artifacts.map((artifact) => {
    const seat = session.seats.find((item) => item.seatId === artifact.seatId);
    if (seat === undefined) {
      throw new MeetingProtocolError(`Meeting disk gate seat is missing: ${artifact.seatId}.`);
    }
    return {
      seatId: artifact.seatId,
      role: seat.role,
      departmentId: seat.departmentId,
      model: seat.model,
      content: artifact.body,
      artifactPath: artifact.artifactPath,
    };
  });
}
