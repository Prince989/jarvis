import type { ReactElement } from 'react';
import type { QaCycleRecord } from '@jarvis/shared';

export function ProductQaPanel(props: { readonly cycles: readonly QaCycleRecord[] }): ReactElement {
  return (
    <section className="live">
      <h3>QA cycles</h3>
      {props.cycles.length === 0 ? <p className="empty">No QA cycle yet.</p> : null}
      {props.cycles.map((cycle) => (
        <article key={cycle.cycle} className="turn">
          <p>Cycle {cycle.cycle}: {cycle.verdict}</p>
          {cycle.tickets.map((ticket) => (
            <div key={ticket.ticketId} className="callout" dir="auto">
              <strong>{ticket.severity}</strong> {ticket.layer}: {ticket.title}
              <ol>
                {ticket.reproSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p>Expected: {ticket.expected}</p>
              <p>Actual: {ticket.actual}</p>
            </div>
          ))}
        </article>
      ))}
    </section>
  );
}
