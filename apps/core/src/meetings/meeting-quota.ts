import type { DepartmentId, ExecutionModelTier, MeetingSessionView, QuotaSnapshot } from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { MeetingEventsHub } from './meeting-events.hub.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MeetingProtocolError } from './meeting.errors.js';
import type { QuotaSnapshotProvider } from '../quota/quota.tokens.js';

export type QuotaGate =
  | { readonly kind: 'continue'; readonly throttled: boolean }
  | { readonly kind: 'paused'; readonly session: MeetingSessionView };

export async function gateQuota(
  quota: QuotaGovernorService,
  alerts: AlertDispatcherService,
  disk: MeetingDiskStore,
  hub: MeetingEventsHub,
  snapshots: QuotaSnapshotProvider,
  session: MeetingSessionView,
  departmentId: DepartmentId,
  model: ExecutionModelTier,
  turn: number,
  evaluatedAt: string,
  signal?: AbortSignal,
): Promise<QuotaGate> {
  const loaded = await Promise.resolve(snapshots());
  if (signal?.aborted) {
    throw new MeetingProtocolError('Meeting turn aborted.');
  }
  const decision = quota.evaluate({
    departmentId,
    requestedModel: model,
    snapshots: forDepartment(departmentId, loaded),
    evaluatedAt,
  });
  if (decision.action === 'allow') return { kind: 'continue', throttled: false };
  if (decision.action === 'throttle') return { kind: 'continue', throttled: true };
  if (decision.action === 'trigger-fallback' && !shiadataParticipates(session)) {
    await alerts.notifyQuotaExhausted({
      departmentId,
      cause: `Meeting quota exhausted. ${decision.reason}`,
      occurredAt: evaluatedAt,
    });
  }
  const stored: MeetingSessionView = {
    ...session,
    status: 'paused-quota',
    stopReason: decision.reason,
    updatedAt: evaluatedAt,
  };
  await disk.writeSession(stored);
  hub.publish({
    kind: 'quota-paused',
    sessionId: session.sessionId,
    timestamp: evaluatedAt,
    turn,
    message: decision.reason,
  });
  return { kind: 'paused', session: stored };
}

function shiadataParticipates(session: MeetingSessionView): boolean {
  if (session.departmentId === 'shiadata' || session.chair.departmentId === 'shiadata') return true;
  return session.seats.some((seat) => seat.departmentId === 'shiadata');
}

function forDepartment(departmentId: DepartmentId, snapshots: readonly QuotaSnapshot[]): readonly QuotaSnapshot[] {
  return snapshots.filter((snapshot) => snapshot.departmentId === departmentId);
}
