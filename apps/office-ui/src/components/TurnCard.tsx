import type { ReactElement } from 'react';
import type { MeetingTurnRecord } from '@jarvis/shared';

export function TurnCard(props: { readonly turn: MeetingTurnRecord }): ReactElement {
  const turn = props.turn;
  return (
    <article className="turn">
      <header>
        <h3>Turn {turn.turn}</h3>
        <span className={turn.consensusReached ? 'pill ok' : 'pill'}>
          {turn.consensusReached ? 'CONSENSUS YES' : 'CONSENSUS NO'}
        </span>
      </header>
      <section className="bubble" dir="auto">
        <h4>{speakerLabel(turn.speaker)}</h4>
        <p dir="auto">{turn.openingMessage}</p>
      </section>
      <div className="seat-grid">
        {turn.seatReplies.map((reply) => (
          <section key={reply.artifactPath} className="bubble" dir="auto">
            <h4>{reply.role}</h4>
            <p className="meta">{reply.departmentId} · {reply.model}</p>
            <p className="meta">{reply.artifactPath}</p>
            <p dir="auto">{reply.content}</p>
          </section>
        ))}
      </div>
      <section className="synthesis" dir="auto">
        <h4>Chair synthesis</h4>
        <p dir="auto">{turn.chairSynthesis}</p>
        <Callout title="Falsifiers" items={turn.falsifiers} />
        <Callout title="Team Briefings" items={turn.teamBriefings} />
        <Callout title="Questions for Founder" items={turn.questionsForFounder} />
        {turn.blockingEscalations.length > 0 ? <Callout title="Blocking Escalations" items={turn.blockingEscalations} danger /> : null}
      </section>
    </article>
  );
}

function Callout(props: { readonly title: string; readonly items: readonly string[]; readonly danger?: boolean }): ReactElement {
  return (
    <div className={props.danger ? 'callout danger' : 'callout'}>
      <h5>{props.title}</h5>
      <ul>
        {props.items.map((item) => <li key={item} dir="auto">{item}</li>)}
      </ul>
    </div>
  );
}

function speakerLabel(speaker: MeetingTurnRecord['speaker']): string {
  if (speaker === 'founder') return 'Founder';
  if (speaker === 'jarvis') return 'Jarvis';
  return 'Team Lead';
}
