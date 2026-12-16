export function productPrompt(productName: string, ideaBrief: string): string {
  return [
    `Write the PRD for ${productName}.`,
    'Use these sections: ## Problem, ## Target Users, ## Core Flows, ## Acceptance Criteria, ## Out of Scope, ## Anti-Mediocrity Bar.',
    'Do not use placeholders. Stay under 400 words.',
    'Idea brief:',
    ideaBrief,
  ].join('\n');
}

export function architecturePrompt(prd: string): string {
  return ['Write ARCH.md from this PRD only. Stay under 400 words.', prd].join('\n');
}

export function designPrompt(prd: string, arch: string): string {
  return ['Write DESIGN.md from the PRD and architecture. Stay under 400 words.', 'PRD:', prd, 'ARCH:', arch].join('\n');
}

export function buildPrompt(prd: string, arch: string, design: string, tickets: string | undefined): string {
  const lines = [
    'Write the build with exactly two sections: ## Implementation Details and ## Black-Box Runtime Brief.',
    'Keep source and internal architecture in Implementation Details.',
    'Keep endpoints, journeys, and behavior in the Black-Box Runtime Brief.',
    'Stay under 500 words.',
    'PRD:',
    prd,
    'ARCH:',
    arch,
    'DESIGN:',
    design,
  ];
  if (tickets !== undefined) {
    lines.push('Fix these QA tickets from the previous cycle:', tickets);
  }
  return lines.join('\n');
}

export function qaPrompt(prd: string, design: string, runtimeBrief: string): string {
  return [
    'You are blind QA. Use only the PRD, the design, and the black-box runtime brief.',
    'Do not assume source code or internal architecture.',
    'Write ## Layer 1: Functional, ## Layer 2: UX & Anti-Mediocrity, and ## Layer 3: Security & Edge Cases.',
    'End with exactly one QA_VERDICT: PASS or QA_VERDICT: FAIL line.',
    'On FAIL, add ## QA Tickets and a ```json array of tickets.',
    'Stay under 500 words.',
    'PRD:',
    prd,
    'DESIGN:',
    design,
    'RUNTIME_BRIEF:',
    runtimeBrief,
  ].join('\n');
}

export function releasePrompt(prd: string, arch: string, qaReport: string): string {
  return [
    'Write RELEASE_SIGNOFF.md with ## Release Checklist, ## Rollback Plan, and ## Launch Decision.',
    'Stay under 300 words.',
    'PRD:',
    prd,
    'ARCH:',
    arch,
    'QA:',
    qaReport,
  ].join('\n');
}
