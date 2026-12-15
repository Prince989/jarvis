import { useCallback, useEffect, useRef, useState } from 'react';
import type { BlockingAlertPayload, CreateMeetingRequest, MeetingSessionView } from '@jarvis/shared';
import {
  createMeeting,
  finalizeMeeting,
  getBlockingAlerts,
  getHealth,
  getMeeting,
  listMeetings,
  postFounderTurn,
  runAutonomousMeeting,
} from '../api/core-client.js';
import { CoreApiError } from '../api/core-error.js';

export interface WarRoomData {
  readonly health: 'ok' | 'down';
  readonly alerts: readonly BlockingAlertPayload[];
  readonly sessions: readonly MeetingSessionView[];
  readonly sessionId?: string;
  readonly session?: MeetingSessionView;
  readonly error?: string;
  readonly busy: boolean;
  refresh(): Promise<void>;
  select(sessionId: string): void;
  create(request: CreateMeetingRequest): Promise<boolean>;
  send(message: string): Promise<void>;
  run(agenda: string, maxRounds: number): Promise<void>;
  finalize(): Promise<void>;
}

export function useWarRoom(): WarRoomData {
  const [health, setHealth] = useState<'ok' | 'down'>('down');
  const [alerts, setAlerts] = useState<readonly BlockingAlertPayload[]>([]);
  const [sessions, setSessions] = useState<readonly MeetingSessionView[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [session, setSession] = useState<MeetingSessionView | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const activeSessionIdRef = useRef<string | undefined>(sessionId);
  const refreshSeqRef = useRef(0);
  activeSessionIdRef.current = sessionId;

  const refresh = useCallback(async (): Promise<void> => {
    const seq = refreshSeqRef.current + 1;
    refreshSeqRef.current = seq;
    const [nextHealth, nextAlerts, nextSessions] = await Promise.all([
      loadHealth(),
      getBlockingAlerts().catch((): readonly BlockingAlertPayload[] => []),
      listMeetings().catch((): readonly MeetingSessionView[] => []),
    ]);
    if (refreshSeqRef.current !== seq) return;
    setHealth(nextHealth);
    setAlerts(nextAlerts);
    setSessions(nextSessions);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (sessionId === undefined) {
      setSession(undefined);
      return;
    }
    let cancelled = false;
    void getMeeting(sessionId)
      .then((next) => {
        if (!cancelled) setSession(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(messageOf(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, revision]);

  async function create(request: CreateMeetingRequest): Promise<boolean> {
    return runAction(async () => {
      const created = await createMeeting(request);
      setSessionId(created.sessionId);
      setSession(created);
    });
  }

  async function send(message: string): Promise<void> {
    const target = activeSessionIdRef.current;
    if (target === undefined) return;
    await runAction(async () => {
      const next = await postFounderTurn(target, { speaker: 'founder', message });
      if (activeSessionIdRef.current !== target) return;
      setSession(next);
    });
  }

  async function run(agenda: string, maxRounds: number): Promise<void> {
    const target = activeSessionIdRef.current;
    if (target === undefined) return;
    await runAction(async () => {
      const next = await runAutonomousMeeting(target, { agenda, maxRounds });
      if (activeSessionIdRef.current !== target) return;
      setSession(next);
    });
  }

  async function finalize(): Promise<void> {
    const target = activeSessionIdRef.current;
    if (target === undefined) return;
    await runAction(async () => {
      const next = await finalizeMeeting(target);
      if (activeSessionIdRef.current !== target) return;
      setSession(next);
    });
  }

  async function runAction(work: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      await work();
      await refresh();
      return true;
    } catch (caught: unknown) {
      setError(messageOf(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    health,
    alerts,
    sessions,
    sessionId,
    session,
    error,
    busy,
    refresh,
    select: setSessionId,
    create,
    send,
    run,
    finalize,
  };
}

function messageOf(caught: unknown): string {
  return caught instanceof CoreApiError ? caught.message : 'Control Plane request failed.';
}

async function loadHealth(): Promise<'ok' | 'down'> {
  try {
    const health = await getHealth();
    return health.status === 'ok' ? 'ok' : 'down';
  } catch {
    return 'down';
  }
}
