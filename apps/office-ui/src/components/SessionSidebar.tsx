import type { ReactElement } from 'react';
import type { MeetingSessionView, ProductRunState } from '@jarvis/shared';
import { modeLabel, sessionLocksShiadata } from '../meetings/meeting-draft.js';

export type WarRoomTab = 'meetings' | 'vault' | 'factory';

export function SessionSidebar(props: {
  readonly tab: WarRoomTab;
  readonly sessions: readonly MeetingSessionView[];
  readonly runs: readonly ProductRunState[];
  readonly selectedId?: string;
  readonly selectedProjectId?: string;
  readonly onTab: (tab: WarRoomTab) => void;
  readonly onCreate: () => void;
  readonly onCreateProduct: () => void;
  readonly onSelect: (sessionId: string) => void;
  readonly onSelectProduct: (projectId: string) => void;
}): ReactElement {
  return (
    <aside className="rail">
      {props.tab === 'factory' ? (
        <button type="button" className="primary" onClick={props.onCreateProduct}>
          + New Product
        </button>
      ) : (
        <button type="button" className="primary" onClick={props.onCreate}>
          + New Meeting
        </button>
      )}
      <div className="tabs" role="tablist">
        <button type="button" aria-selected={props.tab === 'meetings'} onClick={() => props.onTab('meetings')}>
          Meetings
        </button>
        <button type="button" aria-selected={props.tab === 'vault'} onClick={() => props.onTab('vault')}>
          ICM Vault
        </button>
        <button type="button" aria-selected={props.tab === 'factory'} onClick={() => props.onTab('factory')}>
          Product Factory
        </button>
      </div>
      {props.tab === 'meetings' ? (
        <ul className="session-list">
          {props.sessions.map((session) => (
            <li key={session.sessionId}>
              <button
                type="button"
                className={session.sessionId === props.selectedId ? 'session selected' : 'session'}
                onClick={() => props.onSelect(session.sessionId)}
              >
                <span dir="auto">{session.topic}</span>
                <span className="badges">
                  <em>{modeLabel(session.mode)}</em>
                  <em>{session.status}</em>
                  <em>{session.departmentId}</em>
                  {sessionLocksShiadata(session) ? <em className="lock">Hydrogen High Lock</em> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {props.tab === 'factory' ? (
        <ul className="session-list">
          {props.runs.map((run) => (
            <li key={run.projectId}>
              <button
                type="button"
                className={run.projectId === props.selectedProjectId ? 'session selected' : 'session'}
                onClick={() => props.onSelectProduct(run.projectId)}
              >
                <span dir="auto">{run.productName}</span>
                <span className="badges">
                  <em>{run.status}</em>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  );
}
