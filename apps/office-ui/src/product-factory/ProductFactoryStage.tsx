import type { ReactElement } from 'react';
import { PRODUCT_FACTORY_STAGES, type ProductFactoryStage, type ProductRunState } from '@jarvis/shared';
import type { ProductStreamState } from '../api/pf-stream-state.js';
import { ProductArtifactPanel } from './ProductArtifactPanel.js';
import { ProductQaPanel } from './ProductQaPanel.js';

export function ProductFactoryStage(props: {
  readonly run: ProductRunState;
  readonly stream: ProductStreamState;
  readonly busy: boolean;
  readonly error?: string;
  readonly onStart: () => void;
}): ReactElement {
  const paths = recordedPaths(props.run);
  return (
    <section className="room">
      <header className="room-head">
        <h2 dir="auto">{props.run.productName}</h2>
        <p className="meta">{props.run.projectId}</p>
        <p className="badges">
          <em>{props.run.status}</em>
          <em>Cycle {props.run.qaCycle} / 3</em>
        </p>
        {props.run.status === 'created' ? (
          <button className="primary" type="button" disabled={props.busy} onClick={props.onStart}>Start Pipeline</button>
        ) : null}
        {props.error !== undefined ? <p className="error">{props.error}</p> : null}
      </header>
      {props.run.status === 'released' ? <p className="done">RELEASE_SIGNOFF.md is ready.</p> : null}
      {props.run.status === 'escalated-blocked' ? <p className="callout danger">QA stayed blocked after 3 cycles.</p> : null}
      {props.run.status === 'paused-quota' ? <p className="notice">Paused for quota. Resume when the window resets.</p> : null}
      <ol className="stepper">
        {PRODUCT_FACTORY_STAGES.map((stage) => (
          <li key={stage} className={stageClass(props.run, stage)}>{stage}</li>
        ))}
      </ol>
      <section className="live">
        <h3>Live stage</h3>
        <p className="meta">{props.stream.stage === '' ? 'Waiting' : props.stream.stage}</p>
        <pre dir="auto">{props.stream.liveText}</pre>
      </section>
      <ProductQaPanel cycles={props.run.qaCycles} />
      <ProductArtifactPanel key={props.run.projectId} projectId={props.run.projectId} paths={paths} />
    </section>
  );
}

function stageClass(run: ProductRunState, stage: ProductFactoryStage): string {
  if (run.status === 'escalated-blocked' && run.currentStage === stage) return 'blocked';
  if (run.status === 'running' && run.currentStage === stage) return 'active';
  if (run.artifacts.some((artifact) => artifact.stage === stage)) return 'done';
  return 'pending';
}

function recordedPaths(run: ProductRunState): readonly string[] {
  const paths = run.artifacts.map((artifact) => artifact.artifactPath);
  for (const cycle of run.qaCycles) {
    paths.push(cycle.buildArtifactPath, cycle.runtimeBriefPath, cycle.qaReportPath);
    if (cycle.ticketsPath !== undefined) paths.push(cycle.ticketsPath);
  }
  if (run.releaseSignoffPath !== undefined) paths.push(run.releaseSignoffPath);
  return [...new Set(paths)];
}
