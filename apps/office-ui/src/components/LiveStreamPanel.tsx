import type { ReactElement } from 'react';
import type { StreamState } from '../api/stream-state.js';

export function LiveStreamPanel(props: { readonly stream: StreamState }): ReactElement {
  const text = props.stream.statusNote === 'chair' ? props.stream.chairText : activeSeatText(props.stream);
  return (
    <aside className="live">
      <h3>Live</h3>
      <p className="meta">{props.stream.statusNote} {props.stream.activeLabel}</p>
      <pre dir="auto">{text}</pre>
      {props.stream.notice === undefined ? null : <p className="notice" dir="auto">{props.stream.notice}</p>}
      {props.stream.error === undefined ? null : <p className="error" dir="auto">{props.stream.error}</p>}
      <ol className="timeline">
        {props.stream.timeline.map((kind, index) => <li key={`${kind}-${index}`}>{kind}</li>)}
      </ol>
    </aside>
  );
}

function activeSeatText(stream: StreamState): string {
  if (stream.activeLabel === '') return '';
  return stream.seatText[stream.activeLabel] ?? '';
}
