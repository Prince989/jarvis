import type { MeetingMode } from '@jarvis/shared';
import { MeetingProtocolError } from './meeting.errors.js';

export interface ParsedChairSynthesis {
  readonly consensusReached: boolean;
  readonly falsifiers: readonly string[];
  readonly teamBriefings: readonly string[];
  readonly questionsForFounder: readonly string[];
  readonly blockingEscalations: readonly string[];
}

type SectionName = 'falsifiers' | 'briefings' | 'questions' | 'escalations';

export function parseChairSynthesis(raw: string, mode: MeetingMode): ParsedChairSynthesis {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new MeetingProtocolError('Chair synthesis consensus line is missing or ambiguous.');
  }
  const consensusReached = readConsensus(raw);
  const sections = readSections(raw);
  if (sections.falsifiers.length === 0) {
    throw new MeetingProtocolError('Chair synthesis is missing falsifiers.');
  }
  if (mode !== 'founder-interactive' && sections.briefings.length === 0) {
    throw new MeetingProtocolError('Chair synthesis is missing team briefings.');
  }
  if (mode === 'founder-interactive' && sections.questions.length === 0) {
    throw new MeetingProtocolError('Chair synthesis is missing questions for the Founder.');
  }
  return {
    consensusReached,
    falsifiers: sections.falsifiers,
    teamBriefings: sections.briefings,
    questionsForFounder: sections.questions,
    blockingEscalations: sections.escalations,
  };
}

function readConsensus(raw: string): boolean {
  const verdicts: Array<'YES' | 'NO'> = [];
  let fence: OpenFence | undefined;
  for (const line of raw.split(/\r?\n/)) {
    const next = advanceFence(fence, line);
    const crossed = next !== fence;
    fence = next;
    if (crossed || fence !== undefined) continue;
    const matched = /^CONSENSUS:\s*(YES|NO)\s*$/.exec(line.trim());
    const verdict = matched?.[1];
    if (verdict === 'YES' || verdict === 'NO') verdicts.push(verdict);
  }
  if (verdicts.length !== 1) {
    throw new MeetingProtocolError('Chair synthesis consensus line is missing or ambiguous.');
  }
  return verdicts[0] === 'YES';
}

function readSections(raw: string): {
  readonly falsifiers: readonly string[];
  readonly briefings: readonly string[];
  readonly questions: readonly string[];
  readonly escalations: readonly string[];
} {
  const falsifiers: string[] = [];
  const briefings: string[] = [];
  const questions: string[] = [];
  const escalations: string[] = [];
  let section: SectionName | undefined;
  let fence: OpenFence | undefined;
  for (const line of raw.split(/\r?\n/)) {
    const next = advanceFence(fence, line);
    const crossed = next !== fence;
    fence = next;
    if (crossed || fence !== undefined) continue;
    const trimmed = line.trim();
    const heading = readHeading(trimmed);
    if (heading === 'other') {
      section = undefined;
      continue;
    }
    if (heading !== undefined) {
      section = heading;
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
    const text = bullet?.[1]?.trim() ?? '';
    if (text === '' || section === undefined) continue;
    pushSection(section, text, falsifiers, briefings, questions, escalations);
  }
  return { falsifiers, briefings, questions, escalations };
}

function readHeading(trimmed: string): SectionName | 'other' | undefined {
  if (/^##\s+Falsifiers\s*$/.test(trimmed)) return 'falsifiers';
  if (/^##\s+Team Briefings\s*$/.test(trimmed)) return 'briefings';
  if (/^##\s+Questions for Founder\s*$/.test(trimmed)) return 'questions';
  if (/^##\s+Blocking Escalations\s*$/.test(trimmed)) return 'escalations';
  if (/^#{1,6}\s+/.test(trimmed)) return 'other';
  return undefined;
}

function pushSection(
  section: SectionName,
  text: string,
  falsifiers: string[],
  briefings: string[],
  questions: string[],
  escalations: string[],
): void {
  if (section === 'falsifiers') falsifiers.push(text);
  if (section === 'briefings') briefings.push(text);
  if (section === 'questions') questions.push(text);
  if (section === 'escalations') escalations.push(text);
}

type OpenFence = { readonly char: '`' | '~'; readonly length: number };

function advanceFence(open: OpenFence | undefined, line: string): OpenFence | undefined {
  if (open === undefined) return readOpener(line);
  return closesOpenFence(line, open) ? undefined : open;
}

function readOpener(line: string): OpenFence | undefined {
  const matched = /^(`{3,}|~{3,})(.*)$/.exec(line);
  const marker = matched?.[1];
  const info = matched?.[2] ?? '';
  if (marker === undefined) return undefined;
  const char = marker.startsWith('`') ? '`' : '~';
  if (char === '`' && info.includes('`')) return undefined;
  return { char, length: marker.length };
}

function closesOpenFence(line: string, open: OpenFence): boolean {
  const matched = /^(`{3,}|~{3,})[ \t]*$/.exec(line);
  const marker = matched?.[1];
  if (marker === undefined || !marker.startsWith(open.char)) return false;
  return marker.length >= open.length;
}
