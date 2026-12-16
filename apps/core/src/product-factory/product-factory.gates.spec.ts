import { describe, expect, it } from 'vitest';
import { PRD, QA_PASS, RELEASE, parseBuildReady, qaFail } from './product-factory.fixtures.js';
import { parseBuildOutput, validatePrdMarkdown, validateReleaseMarkdown } from './product-factory.gates.js';
import { parseQaOutput } from './product-factory.qa.js';

describe('product factory gates', () => {
  it('rejects a missing PRD section and a placeholder outside a fence', () => {
    expect(() => validatePrdMarkdown(PRD.replace('## Out of Scope\nNative mobile.\n', ''))).toThrow(/Out of Scope/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'TODO later'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'TBD'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'Lorem ipsum copy'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', '```\nTODO later\n```\nSpecific bar.'))).not.toThrow();
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'FIXME the bar'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'a placeholder screen'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'coming soon'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', 'Keep the `coming soon` label.'))).not.toThrow();
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', '``TODO`'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', '` TODO'))).toThrow(/placeholder/);
    expect(() => validatePrdMarkdown(PRD.replace('No filler copy.', '``a `placeholder` example``'))).not.toThrow();
  });

  it('splits the build and rejects a missing half', () => {
    const split = parseBuildOutput(parseBuildReady());
    expect(split.implementation).toContain('BUILD_SECRET_SENTINEL');
    expect(split.runtimeBrief).toContain('RUNTIME_BRIEF_MARKER');
    expect(split.runtimeBrief.includes('BUILD_SECRET_SENTINEL')).toBe(false);
    expect(() => parseBuildOutput('## Implementation Details\nOnly the source.')).toThrow(/runtime brief/);
    const nested = [
      '## Implementation Details',
      '### Modules',
      '```',
      '## Black-Box Runtime Brief',
      'SECRET_IN_FENCE',
      '```',
      'Real modules.',
      '## Black-Box Runtime Brief',
      'Visible brief.',
    ].join('\n');
    const kept = parseBuildOutput(nested);
    expect(kept.implementation).toContain('### Modules');
    expect(kept.implementation).toContain('SECRET_IN_FENCE');
    expect(kept.runtimeBrief).toBe('Visible brief.');
    expect(() => parseBuildOutput('## Implementation Details\n\n## Black-Box Runtime Brief\nBrief.')).toThrow(/missing/);
    expect(() => parseBuildOutput(`${parseBuildReady()}\n## Implementation Details\nAgain.`)).toThrow(/repeats/);
    expect(() => parseBuildOutput(`${parseBuildReady()}\n## Black-Box Runtime Brief\nAgain.`)).toThrow(/repeats/);
  });

  it('parses QA verdicts and ticket rules', () => {
    expect(parseQaOutput(QA_PASS, 1).verdict).toBe('PASS');
    const failed = parseQaOutput(qaFail(), 2);
    expect(failed.verdict).toBe('FAIL');
    expect(failed.tickets[0]?.cycle).toBe(2);
    expect(failed.tickets[0]?.ticketId).toBe('ticket-1');
    expect(() => parseQaOutput(QA_PASS.replace('QA_VERDICT: PASS', 'QA_VERDICT: FAIL'), 1)).toThrow(/at least one ticket/);
    const blocker = `${QA_PASS}\n## QA Tickets\n\`\`\`json\n[{"ticketId":"block-1","severity":"blocker","layer":"security-edge","title":"Open admin","reproSteps":["Call admin"],"expected":"Denied","actual":"Allowed","evidenceRef":"brief"}]\n\`\`\``;
    expect(() => parseQaOutput(blocker, 1)).toThrow(/blocker/);
    const hidden = `~~~~\nQA_VERDICT: FAIL\n\`\`\`\n~~~~\n${QA_PASS}`;
    expect(parseQaOutput(hidden, 1).verdict).toBe('PASS');
    expect(() => parseQaOutput(qaFail().replace('"title":"Run drops the brief"', '"title":""'), 1)).toThrow(/title/);
  });

  it('requires the release sections', () => {
    expect(() => validateReleaseMarkdown(RELEASE)).not.toThrow();
    expect(() => validateReleaseMarkdown(RELEASE.replace('## Rollback Plan\nRevert the sign-off.\n', ''))).toThrow(/Rollback/);
    expect(() => validateReleaseMarkdown(RELEASE.replace('Launch the product.', 'TBD'))).toThrow(/placeholder/);
  });
});
