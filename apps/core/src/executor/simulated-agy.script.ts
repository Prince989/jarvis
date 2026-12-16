import { renderProductFactoryScript } from './simulated-pf.script.js';

export function renderSimulatedOutput(taskRef: string, prompt: string): string {
  const product = renderProductFactoryScript(taskRef, prompt);
  if (product !== undefined) return product;
  const matched = /^meeting:[^:]+:t(\d+):([^:]+)$/.exec(taskRef);
  const turnText = matched?.[1];
  const actor = matched?.[2];
  const turn = turnText === undefined ? 1 : Number(turnText);
  if (actor === 'chair') return chairScript(turn, prompt);
  if (actor !== undefined) return seatScript(actor, turn);
  return `Simulated executor has no meeting script for ${taskRef}.`;
}

export function chunkText(text: string): readonly string[] {
  const parts: string[] = [];
  for (let index = 0; index < text.length; index += 48) {
    parts.push(text.slice(index, index + 48));
  }
  return parts;
}

function seatScript(seatId: string, turn: number): string {
  return [
    `### Position`,
    `Seat ${seatId} on turn ${turn} rejects the easy version of this proposal.`,
    `### Critiques & Blind Spots`,
    `The opening assumes agreement that has not been earned. Weak assumptions stay unnamed.`,
    `### Concrete Alternative`,
    `Name the failing case first, then cut scope to the smallest check that would falsify it.`,
  ].join('\n');
}

function chairScript(turn: number, prompt: string): string {
  const consensus = turn >= 2 || singleRound(prompt) ? 'YES' : 'NO';
  const lines = [
    'The seats disagree on what would actually fail.',
    `CONSENSUS: ${consensus}`,
    '## Falsifiers',
    '- A concrete counterexample lands before the next checkpoint.',
    '## Team Briefings',
    '- Each seat owns one checkable claim and reports only that claim.',
    '## Questions for Founder',
    '- Which failure would make you stop this round?',
  ];
  if (prompt.includes('[ESCALATE]')) {
    lines.push('## Blocking Escalations', '- Founder decision is blocking the next checkpoint.');
  }
  return lines.join('\n');
}

function singleRound(prompt: string): boolean {
  return /single-round/i.test(prompt) || /max(?:imum)?\s*rounds?\s*[:=]?\s*1\b/i.test(prompt);
}
