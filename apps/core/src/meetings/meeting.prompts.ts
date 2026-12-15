import type { MeetingMode, MeetingSpeakerKind } from '@jarvis/shared';
import { MeetingProtocolError } from './meeting.errors.js';

export interface MeetingSeatPromptInput {
  readonly topic: string;
  readonly role: string;
  readonly directive: string;
  readonly turn: number;
  readonly speaker: MeetingSpeakerKind;
  readonly openingMessage: string;
  readonly latestChairSynthesis?: string;
  readonly earlierFalsifiers: readonly string[];
}

export interface ChairPromptInput {
  readonly topic: string;
  readonly mode: MeetingMode;
  readonly turn: number;
  readonly speaker: MeetingSpeakerKind;
  readonly openingMessage: string;
  readonly replies: readonly { readonly seatId: string; readonly role: string; readonly body: string }[];
}

export function buildMeetingSeatPrompt(input: MeetingSeatPromptInput): string {
  const lines = [
    'You are one blind meeting seat. Do not assume other seats have spoken this turn.',
    'Think like a senior teammate. Critique the proposal candidly.',
    'Expose weak assumptions and blind spots of the proposal and of peers.',
    'Disagree directly when the proposal is weak. Do not flatter the Founder or the chair.',
    'Propose a concrete alternative.',
    'Stay concise. Hard budget: 250-300 words.',
    'Use only: Position, Candid Critiques and Blind Spots, Concrete Alternative.',
    'Do not restate the prompt.',
    'Prior context is only the latest chair synthesis and still-open falsifiers.',
    `Topic: ${input.topic}`,
    `Role: ${input.role}`,
    `Directive: ${input.directive}`,
    `Turn: ${input.turn}`,
    `Opening from ${input.speaker}:`,
    input.openingMessage,
  ];
  if (input.turn > 1) {
    appendPrior(lines, input);
  }
  return lines.join('\n');
}

export function buildChairPrompt(input: ChairPromptInput): string {
  const lines = [
    'You are the adversarial chair of this meeting.',
    'Surface candid critiques of the opening assumptions and ideas.',
    'Surface disagreements between team seats.',
    'Stay concise. Hard budget: 400-450 words. No filler.',
    'Include exactly one line that is CONSENSUS: YES or CONSENSUS: NO.',
    'Include a ## Falsifiers section with non-empty bullet points.',
    'Include a ## Team Briefings section with bullet points.',
    'Team Briefings are mandatory for jarvis-cross-team and team-internal.',
    'Include a ## Questions for Founder section with bullet points.',
    'Questions for Founder are mandatory for founder-interactive.',
    'Include ## Blocking Escalations only for genuine blockers. Otherwise omit it.',
    `Mode: ${input.mode}`,
    `Topic: ${input.topic}`,
    `Turn: ${input.turn}`,
    `Opening from ${input.speaker}:`,
    input.openingMessage,
    'Seat artifacts follow. They were read from disk.',
  ];
  for (const reply of input.replies) {
    lines.push(`Seat ${reply.seatId} (${reply.role}):`, reply.body);
  }
  return lines.join('\n');
}

function appendPrior(lines: string[], input: MeetingSeatPromptInput): void {
  if (typeof input.latestChairSynthesis !== 'string' || input.latestChairSynthesis.trim() === '') {
    throw new MeetingProtocolError('Prior chair synthesis is missing.');
  }
  lines.push('Latest chair synthesis:', input.latestChairSynthesis);
  const open = dedupe(input.earlierFalsifiers);
  if (open.length === 0) return;
  lines.push('Still-open falsifiers from earlier turns:');
  for (const item of open) {
    lines.push(`- ${item}`);
  }
}

function dedupe(items: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of items) {
    if (item.trim() === '' || seen.has(item)) continue;
    seen.add(item);
    unique.push(item);
  }
  return unique;
}
