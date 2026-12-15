import { useState, type ReactElement } from 'react';
import type { MeetingSessionView } from '@jarvis/shared';

export function ActionBar(props: {
  readonly session: MeetingSessionView;
  readonly busy: boolean;
  readonly onSend: (message: string) => Promise<void>;
  readonly onRun: (agenda: string, maxRounds: number) => Promise<void>;
  readonly onFinalize: () => Promise<void>;
}): ReactElement {
  const [message, setMessage] = useState('');
  const [agenda, setAgenda] = useState('');
  const [maxRounds, setMaxRounds] = useState(2);
  const open = props.session.status === 'open' || props.session.status === 'awaiting-founder';
  const autonomous = props.session.mode !== 'founder-interactive';
  return (
    <div className="actions">
      {open ? (
        <form onSubmit={(event) => { event.preventDefault(); void props.onSend(message).then(() => setMessage('')); }}>
          <textarea dir="auto" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Founder turn" required />
          <button type="submit" className="primary" disabled={props.busy}>Send Founder Turn</button>
        </form>
      ) : null}
      {autonomous && open ? (
        <form onSubmit={(event) => { event.preventDefault(); void props.onRun(agenda, maxRounds); }}>
          <textarea dir="auto" value={agenda} onChange={(event) => setAgenda(event.target.value)} placeholder="Agenda" required />
          <select aria-label="Max rounds" value={maxRounds} onChange={(event) => setMaxRounds(Number(event.target.value))}>
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
          <button type="submit" className="primary" disabled={props.busy}>Run Autonomous</button>
        </form>
      ) : null}
      {props.session.turns.length > 0 && props.session.status !== 'finalized' && props.session.status !== 'running-turn' ? (
        <button type="button" onClick={() => void props.onFinalize()} disabled={props.busy}>Finalize -&gt; IMPLEMENT.md</button>
      ) : null}
    </div>
  );
}
