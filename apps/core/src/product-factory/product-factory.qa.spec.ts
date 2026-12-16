import { describe, expect, it } from 'vitest';
import { QA_PASS, qaFail } from './product-factory.fixtures.js';
import { parseQaOutput } from './product-factory.qa.js';

describe('parseQaOutput', () => {
  it('rejects duplicate, unsafe, and malformed tickets', () => {
    expect(() => parseQaOutput(withTickets([ticket('ticket-1'), ticket('ticket-1')]), 1)).toThrow(/duplicated/);
    expect(() => parseQaOutput(withTickets([ticket('Ticket-1')]), 1)).toThrow(/invalid/);
    expect(() => parseQaOutput(withTickets([ticket('bad id')]), 1)).toThrow(/invalid/);
    expect(() => parseQaOutput(failBody('```json\n{\n```'), 1)).toThrow(/unreadable/);
    expect(() => parseQaOutput(failBody('```json\n{"ticketId":"ticket-1"}\n```'), 1)).toThrow(/array/);
    expect(() => parseQaOutput(failBody('```json\n[1]\n```'), 1)).toThrow(/unreadable/);
    expect(() => parseQaOutput(withTickets([{ ...ticket('ticket-1'), reproSteps: [] }]), 1)).toThrow(/repro/);
    expect(() => parseQaOutput(withTickets([{ ...ticket('ticket-1'), reproSteps: [' '] }]), 1)).toThrow(/repro/);
  });

  it('rejects missing layers, duplicate verdicts, and bad ticket fences', () => {
    const missing = QA_PASS.replace('## Layer 2: UX & Anti-Mediocrity\nThe copy names the founder job.\n', '');
    expect(() => parseQaOutput(missing, 1)).toThrow(/Layer 2/);
    expect(() => parseQaOutput(`${QA_PASS}\nQA_VERDICT: PASS`, 1)).toThrow(/ambiguous/);
    const fenced = `~~~\n## QA Tickets\n~~~\n${QA_PASS.replace('QA_VERDICT: PASS', 'QA_VERDICT: FAIL')}`;
    expect(() => parseQaOutput(fenced, 1)).toThrow(/at least one ticket/);
    expect(() => parseQaOutput(failBody('No JSON here.'), 1)).toThrow(/JSON/);
    expect(() => parseQaOutput(`${qaFail()}\n\`\`\`json\n[]\n\`\`\``, 1)).toThrow(/JSON/);
    expect(() => parseQaOutput(`${qaFail()}\n## QA Tickets\n\`\`\`json\n[]\n\`\`\``, 1)).toThrow(/repeats/);
    const minor = `${QA_PASS}\n## QA Tickets\n\`\`\`json\n${JSON.stringify([ticket('note-1', 'minor')])}\n\`\`\``;
    expect(parseQaOutput(minor, 1).verdict).toBe('PASS');
    const major = minor.replace('"severity":"minor"', '"severity":"major"');
    expect(parseQaOutput(major, 1).tickets[0]?.severity).toBe('major');
    const blocker = `${QA_PASS}\n## QA Tickets\n\`\`\`json\n${JSON.stringify([ticket('block-1', 'blocker')])}\n\`\`\``;
    expect(() => parseQaOutput(blocker, 1)).toThrow(/blocker/);
  });

  it('accepts a tilde fence and CRLF', () => {
    const raw = qaFail().replaceAll('```json', '~~~json').replaceAll('```', '~~~').replaceAll('\n', '\r\n');
    const parsed = parseQaOutput(raw, 2);
    expect(parsed.verdict).toBe('FAIL');
    expect(parsed.tickets[0]?.ticketId).toBe('ticket-1');
  });
});

function failBody(tickets: string): string {
  return `${QA_PASS.replace('QA_VERDICT: PASS', 'QA_VERDICT: FAIL')}\n## QA Tickets\n${tickets}`;
}

function withTickets(value: readonly unknown[]): string {
  return failBody(`\`\`\`json\n${JSON.stringify(value)}\n\`\`\``);
}

function ticket(ticketId: string, severity = 'major'): Record<string, unknown> {
  return {
    ticketId,
    severity,
    layer: 'functional',
    title: 'Run drops the brief',
    reproSteps: ['Open run'],
    expected: 'Brief is kept',
    actual: 'Brief is dropped',
    evidenceRef: 'brief',
  };
}
