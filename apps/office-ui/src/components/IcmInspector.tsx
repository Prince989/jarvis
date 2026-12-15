import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { DepartmentId, FounderProfileBundle, IcmDocumentType } from '@jarvis/shared';
import { getDepartmentDoc, getDepartments, getFounderProfile } from '../api/core-client.js';
import { CoreApiError } from '../api/core-error.js';

const DOCS: readonly IcmDocumentType[] = ['agents', 'guardrails', 'overview'];

export function IcmInspector(): ReactElement {
  const [departments, setDepartments] = useState<readonly DepartmentId[]>([]);
  const [profile, setProfile] = useState<FounderProfileBundle | undefined>();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | undefined>();
  const docs = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    void getDepartments(controller.signal)
      .then((items) => {
        if (!cancelled) setDepartments(items.map((item) => item.id));
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(text(caught));
      });
    void getFounderProfile(controller.signal)
      .then((next) => {
        if (!cancelled) setProfile(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(text(caught));
      });
    return () => {
      cancelled = true;
      controller.abort();
      docs.current?.abort();
    };
  }, []);

  async function openDoc(departmentId: DepartmentId, docType: IcmDocumentType): Promise<void> {
    docs.current?.abort();
    const controller = new AbortController();
    docs.current = controller;
    try {
      const doc = await getDepartmentDoc(departmentId, docType, controller.signal);
      if (controller.signal.aborted) return;
      setBody(doc.body);
      setError(undefined);
    } catch (caught: unknown) {
      if (controller.signal.aborted) return;
      setError(text(caught));
    }
  }

  return (
    <section className="vault">
      <h2>Founder profile</h2>
      {profile === undefined ? null : (
        <div className="stack">
          <pre dir="auto">{profile.styleAndValues}</pre>
          <pre dir="auto">{profile.learnedPreferences}</pre>
          <pre dir="auto">{profile.weeklyPulse}</pre>
        </div>
      )}
      <h2>Department rules</h2>
      {departments.map((departmentId) => (
        <div key={departmentId} className="doc-row">
          <strong>{departmentId}</strong>
          {DOCS.map((docType) => (
            <button key={docType} type="button" onClick={() => void openDoc(departmentId, docType)}>
              {docLabel(docType)}
            </button>
          ))}
        </div>
      ))}
      {error === undefined ? null : <p className="error" role="alert">{error}</p>}
      <pre dir="auto" className="doc-body">{body}</pre>
    </section>
  );
}

function docLabel(docType: IcmDocumentType): string {
  if (docType === 'agents') return 'AGENTS.md';
  if (docType === 'guardrails') return 'GUARDRAILS.md';
  return 'OVERVIEW.md';
}

function text(caught: unknown): string {
  return caught instanceof CoreApiError ? caught.message : 'Vault request failed.';
}
