import { useEffect, useState, type ReactElement } from 'react';
import { getProductArtifact } from '../api/pf-client.js';
import { CoreApiError } from '../api/core-error.js';

export function ProductArtifactPanel(props: {
  readonly projectId: string;
  readonly paths: readonly string[];
}): ReactElement {
  const [selected, setSelected] = useState<string | undefined>();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    setSelected(undefined);
    setBody('');
    setError(undefined);
  }, [props.projectId]);

  useEffect(() => {
    if (selected === undefined) {
      setBody('');
      return;
    }
    const controller = new AbortController();
    const path = selected;
    setError(undefined);
    void getProductArtifact(props.projectId, path, controller.signal)
      .then((view) => {
        if (!controller.signal.aborted) setBody(view.content);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        setBody('');
        setError(caught instanceof CoreApiError ? caught.message : 'Artifact could not be read.');
      });
    return () => controller.abort();
  }, [props.projectId, selected]);

  return (
    <section className="live">
      <h3>Artifacts</h3>
      <ul className="session-list">
        {props.paths.map((path) => (
          <li key={path}>
            <button type="button" className={path === selected ? 'session selected' : 'session'} onClick={() => setSelected(path)}>
              {fileName(path)}
            </button>
          </li>
        ))}
      </ul>
      {error !== undefined ? <p className="error">{error}</p> : null}
      {body !== '' ? <pre dir="auto">{body}</pre> : null}
    </section>
  );
}

function fileName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}
