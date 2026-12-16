import { BLOCKING_ALERT_CHANNELS, QA_MAX_DEV_CYCLES, type ProductFactoryStage, type ProductRunState } from '@jarvis/shared';
import { loadPrompt } from './product-factory.context.js';
import { assertStageProse, parseBuildOutput, validatePrdMarkdown, validateReleaseMarkdown } from './product-factory.gates.js';
import {
  archLabel,
  buildInternalLabel,
  designLabel,
  prdLabel,
  qaReportLabel,
  qaTicketsLabel,
  releaseLabel,
  runtimeBriefLabel,
} from './product-factory.labels.js';
import { emitQaCycle, emitStageCompleted } from './product-factory.emit.js';
import { parseQaOutput } from './product-factory.qa.js';
import { rememberArtifact, runModelStage, saveStopped, type ProductFactoryDeps } from './product-factory.stage.js';

const LINEAR: readonly ProductFactoryStage[] = ['01_product', '02_architecture', '03_design'];

export async function runProductPipeline(deps: ProductFactoryDeps, state: ProductRunState): Promise<ProductRunState> {
  let current = state;
  for (const stage of LINEAR) {
    const next = await runProseStage(deps, current, stage);
    if (next.status !== 'running') return next;
    current = next;
  }
  const looped = await runDevQaLoop(deps, current);
  if (looped.status !== 'running') return looped;
  return runRelease(deps, looped);
}

async function runProseStage(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  stage: ProductFactoryStage,
): Promise<ProductRunState> {
  const prompt = await loadPrompt(deps.disk, state, stage, 1);
  const step = await runModelStage(deps, state, stage, 1, prompt);
  if (step.kind === 'stopped') return step.state;
  if (stage === '01_product') validatePrdMarkdown(step.text);
  else assertStageProse(stage, step.text);
  const label = proseLabel(state.projectId, stage);
  await deps.disk.writeText(label, step.text);
  const saved = await rememberArtifact(deps, step.state, {
    stage,
    cycle: 1,
    model: state.stageModels[stage],
    artifactPath: label,
    completedAt: state.createdAt,
  });
  emitStageCompleted(deps, saved, stage, 1);
  return saved;
}

async function runDevQaLoop(deps: ProductFactoryDeps, state: ProductRunState): Promise<ProductRunState> {
  let current = state;
  for (let cycle = 1; cycle <= QA_MAX_DEV_CYCLES; cycle += 1) {
    const built = await runBuild(deps, current, cycle);
    if (built.status !== 'running') return built;
    const checked = await runQa(deps, built, cycle);
    if (checked.state.status !== 'running') return checked.state;
    if (checked.verdict === 'PASS') return checked.state;
    if (cycle === QA_MAX_DEV_CYCLES) return escalate(deps, checked.state);
    current = { ...checked.state, qaCycle: cycle + 1 };
  }
  return current;
}

async function runBuild(deps: ProductFactoryDeps, state: ProductRunState, cycle: number): Promise<ProductRunState> {
  const prompt = await loadPrompt(deps.disk, state, '04_build', cycle);
  const step = await runModelStage(deps, state, '04_build', cycle, prompt);
  if (step.kind === 'stopped') return step.state;
  const split = parseBuildOutput(step.text);
  const internal = buildInternalLabel(state.projectId, cycle);
  const brief = runtimeBriefLabel(state.projectId, cycle);
  await deps.disk.writeText(internal, split.implementation);
  await deps.disk.writeText(brief, split.runtimeBrief);
  const withInternal = await rememberArtifact(deps, step.state, {
    stage: '04_build',
    cycle,
    model: state.stageModels['04_build'],
    artifactPath: internal,
    completedAt: state.createdAt,
  });
  const saved = await rememberArtifact(deps, withInternal, {
    stage: '04_build',
    cycle,
    model: state.stageModels['04_build'],
    artifactPath: brief,
    completedAt: state.createdAt,
  });
  emitStageCompleted(deps, saved, '04_build', cycle);
  return saved;
}

async function runQa(
  deps: ProductFactoryDeps,
  state: ProductRunState,
  cycle: number,
): Promise<{ readonly state: ProductRunState; readonly verdict: 'PASS' | 'FAIL' }> {
  const prompt = await loadPrompt(deps.disk, state, '05_qa', cycle);
  const step = await runModelStage(deps, state, '05_qa', cycle, prompt);
  if (step.kind === 'stopped') return { state: step.state, verdict: 'FAIL' };
  const parsed = parseQaOutput(step.text, cycle);
  const report = qaReportLabel(state.projectId, cycle);
  await deps.disk.writeText(report, step.text);
  const ticketsPath = parsed.verdict === 'FAIL' ? qaTicketsLabel(state.projectId, cycle) : undefined;
  if (ticketsPath !== undefined) {
    await deps.disk.writeText(ticketsPath, `${JSON.stringify(parsed.tickets, null, 2)}\n`);
  }
  const next = await rememberArtifact(deps, step.state, {
    stage: '05_qa',
    cycle,
    model: state.stageModels['05_qa'],
    artifactPath: report,
    completedAt: state.createdAt,
  });
  const recorded: ProductRunState = {
    ...next,
    qaCycles: [
      ...next.qaCycles,
      {
        cycle,
        verdict: parsed.verdict,
        buildArtifactPath: buildInternalLabel(state.projectId, cycle),
        runtimeBriefPath: runtimeBriefLabel(state.projectId, cycle),
        qaReportPath: report,
        tickets: parsed.tickets,
        ...(ticketsPath === undefined ? {} : { ticketsPath }),
      },
    ],
  };
  await deps.disk.writeState(recorded);
  emitStageCompleted(deps, recorded, '05_qa', cycle);
  emitQaCycle(deps, recorded, cycle, parsed.verdict);
  return { state: recorded, verdict: parsed.verdict };
}

async function runRelease(deps: ProductFactoryDeps, state: ProductRunState): Promise<ProductRunState> {
  const prompt = await loadPrompt(deps.disk, state, '06_release', state.qaCycle);
  const step = await runModelStage(deps, state, '06_release', state.qaCycle, prompt);
  if (step.kind === 'stopped') return step.state;
  validateReleaseMarkdown(step.text);
  if (deps.signal?.aborted) return saveStopped(deps, step.state, 'aborted', 'Product run aborted.');
  const label = releaseLabel(state.projectId);
  await deps.disk.writeText(label, step.text);
  const released = await rememberArtifact(deps, step.state, {
    stage: '06_release',
    cycle: state.qaCycle,
    model: state.stageModels['06_release'],
    artifactPath: label,
    completedAt: state.createdAt,
  });
  const done: ProductRunState = { ...released, status: 'released', releaseSignoffPath: label };
  await deps.disk.writeState(done);
  emitStageCompleted(deps, done, '06_release', state.qaCycle);
  return done;
}

async function escalate(deps: ProductFactoryDeps, state: ProductRunState): Promise<ProductRunState> {
  const blocked: ProductRunState = {
    ...state,
    status: 'escalated-blocked',
    stopReason: 'QA failed for 3 cycles.',
    updatedAt: state.createdAt,
  };
  await deps.disk.writeState(blocked);
  try {
    await deps.alerts.dispatchBlocking({
      severity: 'blocking',
      departmentId: 'product-factory',
      cause: 'QA failed for 3 cycles.',
      channels: BLOCKING_ALERT_CHANNELS,
      occurredAt: state.createdAt,
    });
  } catch {
    return blocked;
  }
  return blocked;
}

function proseLabel(projectId: string, stage: ProductFactoryStage): string {
  if (stage === '01_product') return prdLabel(projectId);
  if (stage === '02_architecture') return archLabel(projectId);
  return designLabel(projectId);
}
