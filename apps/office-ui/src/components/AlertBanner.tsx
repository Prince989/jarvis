import type { ReactElement } from 'react';
import type { BlockingAlertPayload } from '@jarvis/shared';
import { readCoreUrl } from '../api/core-url.js';

export function AlertBanner(props: {
  readonly health: 'ok' | 'down';
  readonly alerts: readonly BlockingAlertPayload[];
}): ReactElement {
  return (
    <header className="topbar">
      <div className="health">
        <span className={props.health === 'ok' ? 'dot ok' : 'dot down'} />
        <span>Core {readCoreUrl()}</span>
        <strong>{props.health === 'ok' ? 'reachable' : 'unreachable'}</strong>
      </div>
      {props.alerts.length > 0 ? (
        <div className="alert-list" role="alert">
          {props.alerts.map((alert) => (
            <article key={`${alert.departmentId}-${alert.occurredAt}-${alert.cause}`} className="alert-card">
              <strong>BLOCKING · {alert.departmentId}</strong>
              <p dir="auto">{alert.cause}</p>
              <time dateTime={alert.occurredAt}>{alert.occurredAt}</time>
            </article>
          ))}
        </div>
      ) : null}
    </header>
  );
}
