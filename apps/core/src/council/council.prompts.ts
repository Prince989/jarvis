import type { CouncilRoundRecord, DepartmentId } from '@jarvis/shared';
import { CouncilProtocolError } from './council.errors.js';

export interface BlindSeatPromptInput {
  readonly topic: string;
  readonly problemStatement: string;
  readonly role: string;
  readonly directive: string;
  readonly round: number;
  readonly priorSynthesis?: string;
}

export interface SynthesisSeatInput {
  readonly seatId: string;
  readonly role: string;
  readonly body: string;
}

export interface SynthesisPromptInput {
  readonly topic: string;
  readonly problemStatement: string;
  readonly round: number;
  readonly submissions: readonly SynthesisSeatInput[];
}

export interface ParsedSynthesis {
  readonly consensusReached: boolean;
  readonly falsifiers: readonly string[];
}

export function buildBlindSeatPrompt(input: BlindSeatPromptInput): string {
  const lines = [
    'You are one blind council seat. Do not assume other seats have spoken.',
    `Topic: ${input.topic}`,
    `Problem: ${input.problemStatement}`,
    `Role: ${input.role}`,
    `Directive: ${input.directive}`,
    `Round: ${input.round}`,
  ];
  if (input.round > 1) {
    if (typeof input.priorSynthesis !== 'string' || input.priorSynthesis.trim() === '') {
      throw new CouncilProtocolError('Prior synthesis is missing.');
    }
    lines.push('Prior round synthesis:', input.priorSynthesis);
  }
  return lines.join('\n');
}

export function buildSynthesisPrompt(input: SynthesisPromptInput): string {
  const lines = [
    'You are the adversarial council synthesizer.',
    `Topic: ${input.topic}`,
    `Problem: ${input.problemStatement}`,
    `Round: ${input.round}`,
    'Seat artifacts follow. Critique contradictions and dissent across seats.',
    'Include a ## Falsifiers section with bullet points stating what evidence would invalidate the decision.',
    'Include exactly one line that is CONSENSUS: YES or CONSENSUS: NO.',
    'Include an actionable implementation plan.',
  ];
  for (const seat of input.submissions) {
    lines.push(`Seat ${seat.seatId} (${seat.role}):`, seat.body);
  }
  return lines.join('\n');
}

export function parseSynthesisOutput(raw: string): ParsedSynthesis {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new CouncilProtocolError('Synthesis consensus line is missing or ambiguous.');
  }
  const verdicts: Array<'YES' | 'NO'> = [];
  let fence: OpenFence | undefined;
  for (const line of splitLines(raw)) {
    const next = advanceFence(fence, line);
    const crossed = next !== fence;
    fence = next;
    if (crossed || fence !== undefined) {
      continue;
    }
    const matched = /^CONSENSUS:\s*(YES|NO)\s*$/.exec(line.trim());
    const verdict = matched?.[1];
    if (verdict === 'YES' || verdict === 'NO') {
      verdicts.push(verdict);
    }
  }
  if (verdicts.length !== 1) {
    throw new CouncilProtocolError('Synthesis consensus line is missing or ambiguous.');
  }
  const consensus = verdicts[0];
  if (consensus !== 'YES' && consensus !== 'NO') {
    throw new CouncilProtocolError('Synthesis consensus line is missing or ambiguous.');
  }
  return {
    consensusReached: consensus === 'YES',
    falsifiers: readFalsifiers(raw),
  };
}

export function renderImplementMarkdown(input: {
  readonly runId: string;
  readonly departmentId: DepartmentId;
  readonly topic: string;
  readonly rounds: readonly CouncilRoundRecord[];
  readonly finalSynthesis: string;
}): string {
  const last = input.rounds[input.rounds.length - 1];
  if (last === undefined) {
    throw new CouncilProtocolError('Council finished without a round.');
  }
  const lines = [
    '# IMPLEMENT',
    '',
    `- runId: ${input.runId}`,
    `- departmentId: ${input.departmentId}`,
    `- topic: ${input.topic}`,
    `- roundsCompleted: ${input.rounds.length}`,
    '',
    '## Final synthesis',
    '',
    input.finalSynthesis.trim(),
    '',
    '## Falsifiers',
    '',
    ...last.falsifiers.map((item) => `- ${item}`),
    '',
    '## Round artifacts',
    '',
  ];
  for (const round of input.rounds) {
    const seats = round.submissions.map((seat) => seat.artifactPath).join(', ');
    lines.push(`- round ${round.round} seats: ${seats}`);
    lines.push(`- round ${round.round} synthesis: ${round.synthesisArtifactPath}`);
  }
  return `${lines.join('\n')}\n`;
}

function readFalsifiers(raw: string): readonly string[] {
  const found: string[] = [];
  let inSection = false;
  let fence: OpenFence | undefined;
  for (const line of splitLines(raw)) {
    const next = advanceFence(fence, line);
    const crossed = next !== fence;
    fence = next;
    if (crossed || fence !== undefined) {
      continue;
    }
    const trimmed = line.trim();
    if (/^#{1,2}\s+/.test(trimmed)) {
      inSection = /^##\s+Falsifiers\s*$/.test(trimmed);
      continue;
    }
    if (!inSection) {
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
    const text = bullet?.[1];
    if (text !== undefined && text.trim() !== '') {
      found.push(text.trim());
    }
  }
  return found;
}

function splitLines(raw: string): readonly string[] {
  return raw.split(/\r?\n/);
}

type OpenFence = { readonly char: '`' | '~'; readonly length: number };

function advanceFence(open: OpenFence | undefined, line: string): OpenFence | undefined {
  if (open === undefined) {
    return readOpener(line);
  }
  return closesOpenFence(line, open) ? undefined : open;
}

function readOpener(line: string): OpenFence | undefined {
  const matched = /^(`{3,}|~{3,})(.*)$/.exec(line);
  const marker = matched?.[1];
  const info = matched?.[2] ?? '';
  if (marker === undefined) {
    return undefined;
  }
  const char = marker.startsWith('`') ? '`' : '~';
  if (char === '`' && info.includes('`')) {
    return undefined;
  }
  return { char, length: marker.length };
}

function closesOpenFence(line: string, open: OpenFence): boolean {
  const matched = /^(`{3,}|~{3,})[ \t]*$/.exec(line);
  const marker = matched?.[1];
  if (marker === undefined || !marker.startsWith(open.char)) {
    return false;
  }
  return marker.length >= open.length;
}
