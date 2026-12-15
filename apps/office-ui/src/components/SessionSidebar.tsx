import type { ReactElement } from 'react';
import type { MeetingSessionView } from '@jarvis/shared';
import { modeLabel, sessionLocksShiadata } from '../meetings/meeting-draft.js';

export function SessionSidebar(props: {
  readonly tab: 'meetings' | 'vault';
  readonly sessions: readonly MeetingSessionView[];
  readonly selectedId?: string;
  readonly onTab: (tab: 'meetings' | 'vault') => void;
  readonly onCreate: () => void;
  readonly onSelect: (sessionId: string) => void;
}): ReactElement {
  return (
    <aside className="rail">
      <button type="button" className="primary" onClick={props.onCreate}>
        + New Meeting
      </button>
      <div className="tabs" role="tablist">
        <button type="button" aria-selected={props.tab === 'meetings'} onClick={() => props.onTab('meetings')}>
          Meetings
        </button>
        <button type="button" aria-selected={props.tab === 'vault'} onClick={() => props.onTab('vault')}>
          ICM Vault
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
    </aside>
  );
}
