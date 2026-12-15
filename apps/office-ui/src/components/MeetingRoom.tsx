import type { ReactElement } from 'react';
import type { MeetingSessionView } from '@jarvis/shared';
import type { StreamState } from '../api/stream-state.js';
import { modeLabel } from '../meetings/meeting-draft.js';
import { ActionBar } from './ActionBar.js';
import { LiveStreamPanel } from './LiveStreamPanel.js';
import { TurnCard } from './TurnCard.js';

export function MeetingRoom(props: {
  readonly session: MeetingSessionView;
  readonly stream: StreamState;
  readonly busy: boolean;
  readonly error?: string;
  readonly onSend: (message: string) => Promise<void>;
  readonly onRun: (agenda: string, maxRounds: number) => Promise<void>;
  readonly onFinalize: () => Promise<void>;
}): ReactElement {
  const session = props.session;
  return (
    <section className="room">
      <header className="room-head">
        <h2 dir="auto">{session.topic}</h2>
        <p>{modeLabel(session.mode)} · {session.convener.label} · {session.trigger}</p>
        <p dir="auto">{session.triggerReason}</p>
        <p className="pill">{session.status}</p>
        <div className="badges">
          {session.seats.map((seat) => (
            <em key={seat.seatId}>{seat.role} · {seat.departmentId} · {seat.model}</em>
          ))}
        </div>
      </header>
      {session.status === 'finalized' ? (
        <p className="done" role="status">IMPLEMENT.md ready at {session.implementPath ?? `${session.sessionId}/IMPLEMENT.md`}</p>
      ) : null}
      {props.error === undefined ? null : <p className="error" role="alert" dir="auto">{props.error}</p>}
      <div className="room-body">
        <div className="turns">
          {session.turns.map((turn) => <TurnCard key={turn.turn} turn={turn} />)}
        </div>
        <LiveStreamPanel stream={props.stream} />
      </div>
      <ActionBar session={session} busy={props.busy} onSend={props.onSend} onRun={props.onRun} onFinalize={props.onFinalize} />
    </section>
  );
}
