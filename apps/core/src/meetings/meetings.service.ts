import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  AgyExecutor,
  CreateMeetingRequest,
  MeetingSessionView,
  MeetingStatus,
  PostMeetingTurnRequest,
  RunAutonomousMeetingRequest,
} from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { AGY_EXECUTOR } from '../executor/executor.tokens.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { executeAutonomousMeeting } from './meeting-autonomous.js';
import { MeetingEventsHub } from './meeting-events.hub.js';
import { writeFinalizedSession } from './meeting-finalize.js';
import type { MeetingTurnDeps } from './meeting.deps.js';
import { executeMeetingTurn } from './meeting-turn.js';
import { MeetingDiskStore } from './meeting-disk.store.js';
import { MeetingConflictError, MeetingNotFoundError, MeetingValidationError } from './meeting.errors.js';
import { assertSafeMeetingId } from './meeting.ids.js';
import { QUOTA_SNAPSHOT_PROVIDER, type QuotaSnapshotProvider } from '../quota/quota.tokens.js';
import { validateAutonomousRun, validateCreateMeeting, validateMeetingTurn } from './meeting.validate.js';

@Injectable()
export class MeetingsService {
  private readonly active = new Set<string>();

  constructor(
    @Inject(AGY_EXECUTOR) private readonly executor: AgyExecutor,
    @Inject(QuotaGovernorService) private readonly quota: QuotaGovernorService,
    @Inject(AlertDispatcherService) private readonly alerts: AlertDispatcherService,
    @Inject(MeetingDiskStore) private readonly disk: MeetingDiskStore,
    @Inject(MeetingEventsHub) private readonly hub: MeetingEventsHub,
    @Inject(QUOTA_SNAPSHOT_PROVIDER) private readonly snapshots: QuotaSnapshotProvider,
  ) {}

  async createSession(request: CreateMeetingRequest): Promise<MeetingSessionView> {
    const valid = validateCreateMeeting(request);
    const createdAt = valid.createdAt ?? new Date().toISOString();
    const sessionId = valid.sessionId ?? randomUUID();
    assertSafeMeetingId(sessionId, 'sessionId');
    const session: MeetingSessionView = {
      sessionId,
      mode: valid.mode,
      departmentId: valid.departmentId,
      convener: valid.convener,
      trigger: valid.trigger,
      triggerReason: valid.triggerReason,
      topic: valid.topic,
      status: 'open',
      seats: valid.seats,
      chair: valid.chair,
      turns: [],
      createdAt,
      updatedAt: createdAt,
    };
    await this.disk.claimSession(sessionId);
    await this.disk.writeSession(session);
    this.hub.publish({ kind: 'session-created', sessionId, timestamp: createdAt });
    return session;
  }

  async listSessions(): Promise<readonly MeetingSessionView[]> {
    const ids = await this.disk.listSessionIds();
    const sessions: MeetingSessionView[] = [];
    for (const sessionId of ids) {
      try {
        sessions.push(await this.disk.readSession(sessionId));
      } catch (error: unknown) {
        if (error instanceof MeetingNotFoundError) continue;
        throw error;
      }
    }
    return sessions;
  }

  async getSession(sessionId: string): Promise<MeetingSessionView> {
    assertSafeMeetingId(sessionId, 'sessionId');
    return this.disk.readSession(sessionId);
  }

  async postTurn(
    sessionId: string,
    request: PostMeetingTurnRequest,
    signal?: AbortSignal,
  ): Promise<MeetingSessionView> {
    const turn = validateMeetingTurn(request);
    return this.locked(sessionId, turn.evaluatedAt, async (session, evaluatedAt) => {
      if (session.status !== 'open' && session.status !== 'awaiting-founder') {
        throw new MeetingConflictError('Meeting session cannot accept a turn.');
      }
      if (turn.speaker !== 'founder') {
        throw new MeetingValidationError('Only the Founder can post a meeting turn.');
      }
      const outcome = await executeMeetingTurn(this.deps(), session, turn.speaker, turn.message, evaluatedAt, signal);
      return outcome.session;
    });
  }

  async runAutonomous(
    sessionId: string,
    request: RunAutonomousMeetingRequest,
    signal?: AbortSignal,
  ): Promise<MeetingSessionView> {
    const run = validateAutonomousRun(request);
    return this.locked(sessionId, run.evaluatedAt, async (session, evaluatedAt) => {
      if (session.mode === 'founder-interactive') {
        throw new MeetingValidationError('founder-interactive meetings do not run autonomously.');
      }
      if (session.status !== 'open' && session.status !== 'awaiting-founder') {
        throw new MeetingConflictError('Meeting session cannot run autonomously.');
      }
      return executeAutonomousMeeting(this.deps(), session, run.agenda, run.maxRounds ?? 2, evaluatedAt, signal);
    });
  }

  async finalizeSession(sessionId: string): Promise<MeetingSessionView> {
    return this.locked(sessionId, undefined, async (session, updatedAt) => {
      if (session.status === 'finalized') {
        throw new MeetingConflictError('Meeting session is already finalized.');
      }
      if (session.status === 'running-turn') {
        throw new MeetingConflictError('Meeting turn already running.');
      }
      return writeFinalizedSession(this.disk, this.hub, session, updatedAt);
    });
  }

  private async locked(
    sessionId: string,
    suppliedAt: string | undefined,
    body: (session: MeetingSessionView, evaluatedAt: string) => Promise<MeetingSessionView>,
  ): Promise<MeetingSessionView> {
    assertSafeMeetingId(sessionId, 'sessionId');
    this.hold(sessionId);
    const evaluatedAt = suppliedAt ?? new Date().toISOString();
    let previous: MeetingStatus = 'open';
    try {
      const session = await this.getSession(sessionId);
      previous = session.status;
      return await body(session, evaluatedAt);
    } catch (error: unknown) {
      await this.recover(sessionId, previous, evaluatedAt, error);
      throw error;
    } finally {
      this.active.delete(sessionId);
    }
  }

  private hold(sessionId: string): void {
    if (this.active.has(sessionId)) {
      throw new MeetingConflictError('Meeting turn already running.');
    }
    this.active.add(sessionId);
  }

  private deps(): MeetingTurnDeps {
    return {
      executor: this.executor,
      quota: this.quota,
      alerts: this.alerts,
      disk: this.disk,
      hub: this.hub,
      snapshots: this.snapshots,
    };
  }

  private async recover(
    sessionId: string,
    previous: MeetingStatus,
    evaluatedAt: string,
    error: unknown,
  ): Promise<void> {
    try {
      const current = await this.disk.readSession(sessionId);
      if (current.status !== 'running-turn') return;
      await this.disk.writeSession({ ...current, status: previous, updatedAt: evaluatedAt });
    } catch (recoverError: unknown) {
      if (!(recoverError instanceof MeetingNotFoundError)) throw recoverError;
      return;
    }
    const message = error instanceof Error ? error.message : 'Meeting turn failed.';
    this.hub.publish({ kind: 'error', sessionId, timestamp: evaluatedAt, message });
  }
}
