const STAGES = ['01_product', '02_architecture', '03_design', '04_build', '05_qa', '06_release'] as const;

type ProductStage = (typeof STAGES)[number];

export function renderProductFactoryScript(taskRef: string, prompt: string): string | undefined {
  const matched = /^pf:[a-z0-9][a-z0-9_-]{0,63}:(01_product|02_architecture|03_design|04_build|05_qa|06_release):c(\d+)$/.exec(
    taskRef,
  );
  const stage = matched?.[1];
  const cycleText = matched?.[2];
  if (!isStage(stage) || cycleText === undefined) return undefined;
  const cycle = Number(cycleText);
  if (stage === '01_product') return prdScript(prompt);
  if (stage === '02_architecture') return '## Architecture\nOne module owns the run and writes each artifact before the next stage.';
  if (stage === '03_design') return '## Design\nThe founder sees the brief, the cycle, and the sign-off on one screen.';
  if (stage === '04_build') return buildScript();
  if (stage === '05_qa') return qaScript(prompt, cycle);
  return releaseScript();
}

function prdScript(prompt: string): string {
  return [
    '## Problem',
    'Founders lose the next step.',
    '## Target Users',
    'A single founder.',
    '## Core Flows',
    'Capture the brief and release it.',
    '## Acceptance Criteria',
    'A signed release exists.',
    '## Out of Scope',
    'Native mobile.',
    '## Anti-Mediocrity Bar',
    marker(prompt),
  ].join('\n');
}

function buildScript(): string {
  return ['## Implementation Details', 'Private modules stay on disk.', '## Black-Box Runtime Brief', 'POST /run returns the brief.'].join('\n');
}

function qaScript(prompt: string, cycle: number): string {
  const fail = prompt.includes('[QA_FAIL_ALL]') || (prompt.includes('[QA_FAIL_ONCE]') && cycle === 1);
  const lines = [
    '## Layer 1: Functional',
    'The run returns the brief.',
    '## Layer 2: UX & Anti-Mediocrity',
    'The copy names the founder job.',
    '## Layer 3: Security & Edge Cases',
    'Empty input is rejected.',
    `QA_VERDICT: ${fail ? 'FAIL' : 'PASS'}`,
  ];
  if (fail) {
    lines.push('## QA Tickets', '```json', JSON.stringify([ticket(cycle)]), '```');
  }
  return lines.join('\n');
}

function releaseScript(): string {
  return ['## Release Checklist', 'PRD and QA passed.', '## Rollback Plan', 'Revert the sign-off.', '## Launch Decision', 'Launch the product.'].join('\n');
}

function marker(prompt: string): string {
  if (prompt.includes('[QA_FAIL_ALL]')) return 'Test mode [QA_FAIL_ALL].';
  if (prompt.includes('[QA_FAIL_ONCE]')) return 'Test mode [QA_FAIL_ONCE].';
  return 'Name the job in one sentence.';
}

function ticket(cycle: number): Record<string, unknown> {
  return {
    ticketId: `qa-${cycle}`,
    severity: 'major',
    layer: 'functional',
    title: 'Brief is dropped',
    reproSteps: ['Open the run', 'Submit the brief'],
    expected: 'Brief stays visible',
    actual: 'Brief is dropped',
    evidenceRef: 'runtime-brief',
  };
}

function isStage(value: string | undefined): value is ProductStage {
  return STAGES.some((item) => item === value);
}
