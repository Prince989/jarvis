import { describe, expect, it } from 'vitest';
import { CouncilProtocolError } from './council.errors.js';
import { parseSynthesisOutput } from './council.prompts.js';

describe('parseSynthesisOutput', () => {
  it('rejects a missing or duplicate consensus line', () => {
    expect(() => parseSynthesisOutput('## Falsifiers\n- one\n')).toThrow(CouncilProtocolError);
    expect(() => parseSynthesisOutput('CONSENSUS: YES\nCONSENSUS: NO\n## Falsifiers\n- one\n')).toThrow(
      CouncilProtocolError,
    );
  });

  it('ignores consensus written in prose or inside fences', () => {
    const parsed = parseSynthesisOutput(
      [
        'See CONSENSUS: YES inside the sentence.',
        '```',
        'CONSENSUS: YES',
        '```',
        '~~~',
        'CONSENSUS: NO',
        '~~~',
        '## Falsifiers',
        '- a real falsifier',
        'CONSENSUS: NO',
      ].join('\n'),
    );
    expect(parsed.consensusReached).toBe(false);
    expect(parsed.falsifiers).toEqual(['a real falsifier']);
  });

  it('handles CRLF, empty bullets, star bullets, and heading boundaries', () => {
    const parsed = parseSynthesisOutput(
      [
        '## Falsifiers',
        '### Detail',
        '- kept',
        '-   ',
        '* also kept',
        '```',
        '- fenced bullet',
        '```',
        '# Next',
        '- dropped',
        'CONSENSUS: YES',
      ].join('\r\n'),
    );
    expect(parsed.consensusReached).toBe(true);
    expect(parsed.falsifiers).toEqual(['kept', 'also kept']);
  });

  it('keeps a backtick fence open when a tilde fence appears inside it', () => {
    const parsed = parseSynthesisOutput(
      [
        '```',
        'CONSENSUS: YES',
        '~~~',
        'CONSENSUS: NO',
        '## Falsifiers',
        '- fenced',
        '```',
        '## Falsifiers',
        '- real',
        'CONSENSUS: NO',
      ].join('\n'),
    );
    expect(parsed.consensusReached).toBe(false);
    expect(parsed.falsifiers).toEqual(['real']);
  });

  it('does not treat inline backticks or a backtick in the info string as a fence', () => {
    const parsed = parseSynthesisOutput(
      [
        'Use `CONSENSUS: YES` inline.',
        '```bad`info',
        'CONSENSUS: YES',
        '## Falsifiers',
        '- real',
      ].join('\n'),
    );
    expect(parsed.consensusReached).toBe(true);
    expect(parsed.falsifiers).toEqual(['real']);
  });
});
