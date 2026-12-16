import {
  isQaLayer,
  isQaTicketSeverity,
  type QaTicket,
} from '@jarvis/shared';
import { ProductFactoryProtocolError, ProductFactoryValidationError } from './product-factory.errors.js';
import { advanceFence, matchFenceOpen, outsideLines, type OpenFence } from './product-factory.fences.js';
import { assertAntiMediocrity } from './product-factory.gates.js';
import { assertSafeProductId } from './product-factory.ids.js';
import { countSectionHeading, sectionText } from './product-factory.sections.js';

const LAYERS = [
  '## Layer 1: Functional',
  '## Layer 2: UX & Anti-Mediocrity',
  '## Layer 3: Security & Edge Cases',
] as const;

export interface ParsedQa {
  readonly verdict: 'PASS' | 'FAIL';
  readonly tickets: readonly QaTicket[];
}

export function parseQaOutput(raw: string, cycle: number): ParsedQa {
  assertAntiMediocrity('05_qa', raw);
  const verdict = readVerdict(raw);
  for (const heading of LAYERS) {
    if (sectionText(raw, heading) === '') {
      throw new ProductFactoryProtocolError(`QA report is missing ${heading}.`);
    }
  }
  const tickets = readTickets(raw, cycle);
  if (verdict === 'FAIL' && tickets.length < 1) {
    throw new ProductFactoryProtocolError('A failing QA report needs at least one ticket.');
  }
  if (verdict === 'PASS' && tickets.some((ticket) => ticket.severity === 'blocker')) {
    throw new ProductFactoryProtocolError('A passing QA report cannot contain a blocker.');
  }
  return { verdict, tickets };
}

function readVerdict(raw: string): 'PASS' | 'FAIL' {
  const found: Array<'PASS' | 'FAIL'> = [];
  for (const line of outsideLines(raw)) {
    const matched = /^QA_VERDICT:\s*(PASS|FAIL)\s*$/.exec(line.trim());
    const verdict = matched?.[1];
    if (verdict === 'PASS' || verdict === 'FAIL') found.push(verdict);
  }
  const verdict = found.length === 1 ? found[0] : undefined;
  if (verdict === undefined) {
    throw new ProductFactoryProtocolError('QA verdict is missing or ambiguous.');
  }
  return verdict;
}

function readTickets(raw: string, cycle: number): readonly QaTicket[] {
  const count = countSectionHeading(raw, '## QA Tickets');
  if (count > 1) throw new ProductFactoryProtocolError('QA report repeats ## QA Tickets.');
  if (count === 0) return [];
  const blocks = jsonBlocks(sectionText(raw, '## QA Tickets'));
  const json = blocks.length === 1 ? blocks[0] : undefined;
  if (json === undefined) {
    throw new ProductFactoryProtocolError('QA tickets JSON block is missing.');
  }
  return parseTickets(parseJson(json), cycle);
}

function jsonBlocks(section: string): readonly string[] {
  const blocks: string[] = [];
  let fence: OpenFence | undefined;
  let info = '';
  const body: string[] = [];
  for (const line of section.split(/\r?\n/)) {
    if (fence === undefined) {
      const opened = matchFenceOpen(line);
      fence = opened?.fence;
      info = opened?.info.trim() ?? '';
      body.length = 0;
      continue;
    }
    const next = advanceFence(fence, line);
    if (next === undefined) {
      if (/^json\b/i.test(info)) blocks.push(body.join('\n'));
      fence = undefined;
      info = '';
      body.length = 0;
      continue;
    }
    body.push(line);
  }
  return blocks;
}

function parseTickets(value: unknown, cycle: number): readonly QaTicket[] {
  if (!Array.isArray(value)) {
    throw new ProductFactoryProtocolError('QA tickets JSON must be an array.');
  }
  const seen = new Set<string>();
  return value.map((item) => {
    const ticket = readTicket(item, cycle);
    if (seen.has(ticket.ticketId)) {
      throw new ProductFactoryProtocolError('QA ticket id is duplicated.');
    }
    seen.add(ticket.ticketId);
    return ticket;
  });
}

function readTicket(value: unknown, cycle: number): QaTicket {
  if (!isRecord(value)) throw new ProductFactoryProtocolError('QA ticket was unreadable.');
  if (!isQaTicketSeverity(value.severity) || !isQaLayer(value.layer)) {
    throw new ProductFactoryProtocolError('QA ticket severity or layer is invalid.');
  }
  let ticketId = '';
  try {
    ticketId = assertSafeProductId(value.ticketId, 'ticketId');
  } catch (error: unknown) {
    if (error instanceof ProductFactoryValidationError) {
      throw new ProductFactoryProtocolError('QA ticket id is invalid.');
    }
    throw error;
  }
  return {
    ticketId,
    cycle,
    severity: value.severity,
    layer: value.layer,
    title: required(value.title, 'title'),
    reproSteps: readSteps(value.reproSteps),
    expected: required(value.expected, 'expected'),
    actual: required(value.actual, 'actual'),
    evidenceRef: required(value.evidenceRef, 'evidenceRef'),
  };
}

function readSteps(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || value.some((step) => typeof step !== 'string' || step.trim() === '')) {
    throw new ProductFactoryProtocolError('QA ticket repro steps are empty.');
  }
  const steps: string[] = [];
  for (const step of value) {
    if (typeof step === 'string') steps.push(step);
  }
  return steps;
}

function required(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ProductFactoryProtocolError(`QA ticket ${label} is required.`);
  }
  return value;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new ProductFactoryProtocolError('QA tickets JSON is unreadable.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
