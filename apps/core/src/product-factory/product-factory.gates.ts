import type { ProductFactoryStage } from '@jarvis/shared';
import { ProductFactoryProtocolError } from './product-factory.errors.js';
import { outsideLines } from './product-factory.fences.js';
import { countSectionHeading, sectionText } from './product-factory.sections.js';

const LAZY = /\b(?:tbd|todo|fixme|placeholder|coming soon|lorem ipsum)\b/i;

const PRD_SECTIONS = [
  '## Problem',
  '## Target Users',
  '## Core Flows',
  '## Acceptance Criteria',
  '## Out of Scope',
  '## Anti-Mediocrity Bar',
] as const;

export interface BuildSplit {
  readonly implementation: string;
  readonly runtimeBrief: string;
}

export function assertAntiMediocrity(stage: ProductFactoryStage, raw: string): void {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new ProductFactoryProtocolError(`${stage} output is empty.`);
  }
  for (const line of outsideLines(raw)) {
    if (LAZY.test(stripInlineCode(line))) {
      throw new ProductFactoryProtocolError(`${stage} output contains a placeholder.`);
    }
  }
}

function stripInlineCode(line: string): string {
  let result = '';
  let index = 0;
  while (index < line.length) {
    if (line[index] !== '`') {
      result += line[index] ?? '';
      index += 1;
      continue;
    }
    const opener = backtickRun(line, index);
    const closer = findExactRun(line, index + opener, opener);
    if (closer < 0) {
      result += line.slice(index);
      break;
    }
    result += ' ';
    index = closer + opener;
  }
  return result;
}

function backtickRun(line: string, index: number): number {
  let length = 0;
  while (line[index + length] === '`') length += 1;
  return length;
}

function findExactRun(line: string, start: number, length: number): number {
  let index = start;
  while (index < line.length) {
    if (line[index] !== '`') {
      index += 1;
      continue;
    }
    const run = backtickRun(line, index);
    if (run === length) return index;
    index += run;
  }
  return -1;
}

export function validatePrdMarkdown(raw: string): void {
  assertAntiMediocrity('01_product', raw);
  for (const heading of PRD_SECTIONS) {
    if (sectionText(raw, heading) === '') {
      throw new ProductFactoryProtocolError(`PRD is missing ${heading}.`);
    }
  }
}

export function parseBuildOutput(raw: string): BuildSplit {
  assertAntiMediocrity('04_build', raw);
  const implementation = oneSection(raw, '## Implementation Details');
  const runtimeBrief = oneSection(raw, '## Black-Box Runtime Brief');
  return { implementation, runtimeBrief };
}

function oneSection(raw: string, heading: string): string {
  const count = countSectionHeading(raw, heading);
  if (count > 1) {
    throw new ProductFactoryProtocolError(`Build output repeats ${heading}.`);
  }
  const text = sectionText(raw, heading);
  if (count === 0 || text === '') {
    throw new ProductFactoryProtocolError('Build output is missing its implementation or runtime brief.');
  }
  return text;
}

export function validateReleaseMarkdown(raw: string): void {
  assertAntiMediocrity('06_release', raw);
  for (const heading of ['## Release Checklist', '## Rollback Plan', '## Launch Decision']) {
    if (sectionText(raw, heading) === '') {
      throw new ProductFactoryProtocolError(`Release sign-off is missing ${heading}.`);
    }
  }
}

export function assertStageProse(stage: ProductFactoryStage, raw: string): void {
  assertAntiMediocrity(stage, raw);
}
