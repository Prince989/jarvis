import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreateProductRunRequest, ProductRunState } from '@jarvis/shared';
import { CoreApiError } from '../api/core-error.js';
import { createProductRun, executeProductRun, getProductRun, listProductRuns } from '../api/pf-client.js';

export interface ProductFactoryData {
  readonly runs: readonly ProductRunState[];
  readonly projectId?: string;
  readonly run?: ProductRunState;
  readonly error?: string;
  readonly busy: boolean;
  refresh(): Promise<void>;
  select(projectId: string): void;
  create(request: CreateProductRunRequest): Promise<boolean>;
  execute(): Promise<void>;
}

export function useProductFactory(onEscalated: () => void): ProductFactoryData {
  const [runs, setRuns] = useState<readonly ProductRunState[]>([]);
  const [projectId, setProjectId] = useState<string | undefined>();
  const [run, setRun] = useState<ProductRunState | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const refreshSeqRef = useRef(0);
  const activeProjectIdRef = useRef<string | undefined>(projectId);
  const escalated = useRef(onEscalated);
  activeProjectIdRef.current = projectId;
  escalated.current = onEscalated;

  const refresh = useCallback(async (): Promise<void> => {
    const seq = refreshSeqRef.current + 1;
    refreshSeqRef.current = seq;
    const nextRuns = await listProductRuns().catch((): readonly ProductRunState[] => []);
    if (refreshSeqRef.current !== seq) return;
    setRuns(nextRuns);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (projectId === undefined) {
      setRun(undefined);
      return;
    }
    const target = projectId;
    let cancelled = false;
    void getProductRun(target)
      .then((next) => {
        if (cancelled || activeProjectIdRef.current !== target) return;
        setRun(next);
        if (next.status === 'escalated-blocked') escalated.current();
      })
      .catch((caught: unknown) => {
        if (!cancelled && activeProjectIdRef.current === target) setError(messageOf(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, revision]);

  async function create(request: CreateProductRunRequest): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      const created = await createProductRun(request);
      setProjectId(created.projectId);
      setRun(created);
      await refresh();
      return true;
    } catch (caught: unknown) {
      setError(messageOf(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function execute(): Promise<void> {
    const target = activeProjectIdRef.current;
    if (target === undefined) return;
    setBusy(true);
    setError(undefined);
    try {
      const next = await executeProductRun(target, {});
      if (activeProjectIdRef.current === target) setRun(next);
      if (next.status === 'escalated-blocked') escalated.current();
      await refresh();
    } catch (caught: unknown) {
      if (activeProjectIdRef.current === target) setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return { runs, projectId, run, error, busy, refresh, select: setProjectId, create, execute };
}

function messageOf(caught: unknown): string {
  return caught instanceof CoreApiError ? caught.message : 'Control Plane request failed.';
}
