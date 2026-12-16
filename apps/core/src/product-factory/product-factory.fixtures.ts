import type { AgyStreamEvent, ProductFactoryStageModels, StartProductRunRequest } from '@jarvis/shared';

export const EVALUATED_AT = '2026-12-15T00:00:00.000Z';

export function stageModels(): ProductFactoryStageModels {
  return {
    '01_product': 'argon',
    '02_architecture': 'argon',
    '03_design': 'argon',
    '04_build': 'argon',
    '05_qa': 'argon',
    '06_release': 'argon',
  };
}

export function runRequest(patch: Partial<StartProductRunRequest> = {}): StartProductRunRequest {
  return {
    projectId: 'queue',
    productName: 'Queue',
    ideaBrief: 'Ship one honest workflow.',
    stageModels: stageModels(),
    evaluatedAt: EVALUATED_AT,
    ...patch,
  };
}

export function script(body: string): readonly AgyStreamEvent[] {
  return [{ kind: 'data', data: body }, { kind: 'end', exitCode: 0 }];
}

export const PRD = [
  '## Problem',
  'PRD_MARKER founders lose the brief.',
  '## Target Users',
  'A single founder.',
  '## Core Flows',
  'Capture, review, and release.',
  '## Acceptance Criteria',
  'A signed release exists.',
  '## Out of Scope',
  'Native mobile.',
  '## Anti-Mediocrity Bar',
  'No filler copy.',
].join('\n');

export const ARCH = '## Architecture\nARCH_SECRET_SENTINEL stays internal.';
export const DESIGN = '## Design\nDESIGN_MARKER screens stay obvious.';

export function parseBuildReady(): string {
  return BUILD;
}

export const BUILD = [
  '## Implementation Details',
  'BUILD_SECRET_SENTINEL private modules.',
  '## Black-Box Runtime Brief',
  'RUNTIME_BRIEF_MARKER POST /run returns the brief.',
].join('\n');

export const QA_PASS = [
  '## Layer 1: Functional',
  'The run endpoint returns the brief.',
  '## Layer 2: UX & Anti-Mediocrity',
  'The copy names the founder job.',
  '## Layer 3: Security & Edge Cases',
  'Empty input is rejected.',
  'QA_VERDICT: PASS',
].join('\n');

export const RELEASE = [
  '## Release Checklist',
  'PRD and QA passed.',
  '## Rollback Plan',
  'Revert the sign-off.',
  '## Launch Decision',
  'Launch the product.',
].join('\n');

export function qaFail(ticketId = 'ticket-1'): string {
  return [
    '## Layer 1: Functional',
    'The brief disappears.',
    '## Layer 2: UX & Anti-Mediocrity',
    'The empty state is vague.',
    '## Layer 3: Security & Edge Cases',
    'A blank id is accepted.',
    'QA_VERDICT: FAIL',
    '## QA Tickets',
    '```json',
    JSON.stringify([
      {
        ticketId,
        severity: 'major',
        layer: 'functional',
        title: 'Run drops the brief',
        reproSteps: ['Open run', 'Submit'],
        expected: 'Brief is kept',
        actual: 'Brief is dropped',
        evidenceRef: 'RUNTIME_BRIEF_MARKER',
      },
    ]),
    '```',
  ].join('\n');
}
