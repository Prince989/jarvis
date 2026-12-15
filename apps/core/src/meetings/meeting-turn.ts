import type { MeetingSessionView, MeetingSpeakerKind } from '@jarvis/shared';
import { loadSeatContext } from './meeting-context.js';
import { finishMeetingChair } from './meeting-chair.js';
import type { MeetingTurnDeps } from './meeting.deps.js';
import { MeetingProtocolError } from './meeting.errors.js';
import { gateQuota } from './meeting-quota.js';
import { runMeetingSeat } from './meeting-seat.js';

export interface MeetingTurnOutcome {
  readonly session: MeetingSessionView;
  readonly throttled: boolean;
}

export async function executeMeetingTurn(
  deps: MeetingTurnDeps,
  session: MeetingSessionView,
  speaker: MeetingSpeakerKind,
  openingMessage: string,
  evaluatedAt: string,
  signal?: AbortSignal,
): Promise<MeetingTurnOutcome> {
  const turn = session.turns.length + 1;
  const running: MeetingSessionView = { ...session, status: 'running-turn', updatedAt: evaluatedAt };
  await deps.disk.writeSession(running);
  deps.hub.publish({ kind: 'turn-started', sessionId: session.sessionId, timestamp: evaluatedAt, turn });
  await deps.disk.writeOpening(session.sessionId, turn, openingMessage);
  const context = await loadSeatContext(deps.disk, session, turn);
  let throttled = false;
  for (const seat of session.seats) {
    const gate = await gateQuota(
      deps.quota,
      deps.alerts,
      deps.disk,
      deps.hub,
      deps.snapshots,
      running,
      seat.departmentId,
      seat.model,
      turn,
      evaluatedAt,
      signal,
    );
    if (gate.kind === 'paused') return { session: gate.session, throttled: false };
    if (gate.throttled) throttled = true;
    if (signal?.aborted) throw new MeetingProtocolError('Meeting turn aborted.');
    await runMeetingSeat(deps, session, seat, speaker, openingMessage, context, evaluatedAt, turn, signal);
  }
  const chairGate = await gateQuota(
    deps.quota,
    deps.alerts,
    deps.disk,
    deps.hub,
    deps.snapshots,
    running,
    session.chair.departmentId,
    session.chair.model,
    turn,
    evaluatedAt,
    signal,
  );
  if (chairGate.kind === 'paused') return { session: chairGate.session, throttled: false };
  if (chairGate.throttled) throttled = true;
  const finished = await finishMeetingChair(deps, running, speaker, openingMessage, evaluatedAt, turn, signal);
  return { session: finished, throttled };
}
