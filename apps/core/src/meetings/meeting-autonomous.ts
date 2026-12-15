import { BLOCKING_ALERT_CHANNELS, type MeetingSessionView } from '@jarvis/shared';
import { writeFinalizedSession } from './meeting-finalize.js';
import { executeMeetingTurn } from './meeting-turn.js';
import type { MeetingTurnDeps } from './meeting.deps.js';
import { MeetingProtocolError } from './meeting.errors.js';

export async function executeAutonomousMeeting(
  deps: MeetingTurnDeps,
  session: MeetingSessionView,
  agenda: string,
  maxRounds: number,
  evaluatedAt: string,
  signal?: AbortSignal,
): Promise<MeetingSessionView> {
  let current = session;
  for (let round = 1; round <= maxRounds; round += 1) {
    const outcome = await executeMeetingTurn(
      deps,
      current,
      session.convener.kind,
      agenda,
      evaluatedAt,
      signal,
    );
    current = outcome.session;
    if (current.status === 'paused-quota') return current;
    const last = current.turns[current.turns.length - 1];
    if (last === undefined) {
      throw new MeetingProtocolError('Meeting finished a round without a turn.');
    }
    if (last.blockingEscalations.length > 0) {
      await dispatchRoundAlert(deps, current, last.blockingEscalations, evaluatedAt);
    }
    const capped = last.consensusReached || outcome.throttled || round >= maxRounds;
    if (!capped) continue;
    if (signal?.aborted) {
      throw new MeetingProtocolError('Meeting turn aborted.');
    }
    return writeFinalizedSession(deps.disk, deps.hub, current, evaluatedAt);
  }
  return current;
}

async function dispatchRoundAlert(
  deps: MeetingTurnDeps,
  session: MeetingSessionView,
  escalations: readonly string[],
  evaluatedAt: string,
): Promise<void> {
  try {
    await deps.alerts.dispatchBlocking({
      severity: 'blocking',
      departmentId: session.departmentId,
      cause: escalations.join(' '),
      channels: BLOCKING_ALERT_CHANNELS,
      occurredAt: evaluatedAt,
    });
  } catch (error: unknown) {
    deps.hub.publish({
      kind: 'error',
      sessionId: session.sessionId,
      timestamp: evaluatedAt,
      message: alertFailureMessage(error),
    });
  }
}

function alertFailureMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : '';
  if (raw === '' || raw.includes('/') || raw.includes('\\') || /^[A-Za-z]:/.test(raw)) {
    return 'Blocking alert failed.';
  }
  return raw;
}
