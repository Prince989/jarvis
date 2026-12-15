import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MeetingProtocolError } from './meeting.errors.js';
import { parseChairSynthesis } from './meeting-chair.parse.js';
import { meetingRequest, openMeeting, script } from './meetings.spec-support.js';

describe('parseChairSynthesis', () => {
  it('ignores a mismatched fence and keeps the real consensus', () => {
    const raw = [
      '```',
      'CONSENSUS: YES',
      '~~~',
      '## Falsifiers',
      '- fake',
      '```',
      'CONSENSUS: NO',
      '## Falsifiers',
      '- real',
      '## Questions for Founder',
      '- ask',
    ].join('\n');
    const parsed = parseChairSynthesis(raw, 'founder-interactive');
    expect(parsed.consensusReached).toBe(false);
    expect(parsed.falsifiers).toEqual(['real']);
    expect(parsed.questionsForFounder).toEqual(['ask']);
  });

  it('rejects a missing or duplicate consensus line', () => {
    expect(() => parseChairSynthesis(interactive(''), 'founder-interactive')).toThrow(MeetingProtocolError);
    const duplicate = ['CONSENSUS: YES', 'CONSENSUS: NO', interactiveBody()].join('\n');
    expect(() => parseChairSynthesis(duplicate, 'founder-interactive')).toThrow(/ambiguous/);
  });

  it('requires team briefings in autonomous modes and ignores empty bullets', () => {
    const missingBriefing = ['CONSENSUS: NO', interactiveBody()].join('\n');
    expect(() => parseChairSynthesis(missingBriefing, 'jarvis-cross-team')).toThrow(/team briefings/);
    const crlf = ['CONSENSUS: YES', '## Falsifiers', '- real', '## Team Briefings', '- brief'].join('\r\n');
    expect(parseChairSynthesis(crlf, 'team-internal').teamBriefings).toEqual(['brief']);
    const ended = [
      'CONSENSUS: NO',
      '## Falsifiers',
      '- real',
      '- ',
      '# Notes',
      '- ignored',
      '## Questions for Founder',
      '-',
      '- ask',
    ].join('\n');
    const parsed = parseChairSynthesis(ended, 'founder-interactive');
    expect(parsed.falsifiers).toEqual(['real']);
    expect(parsed.questionsForFounder).toEqual(['ask']);
  });

  it('does not write chair-synthesis.md when parsing fails', async () => {
    const harness = await openMeeting();
    try {
      harness.stub.enqueue(script('seat-a'));
      harness.stub.enqueue(script('seat-b'));
      harness.stub.enqueue(script('no falsifiers here'));
      const created = await harness.service.createSession(meetingRequest());
      await expect(
        harness.service.postTurn(created.sessionId, { speaker: 'founder', message: 'go' }),
      ).rejects.toBeInstanceOf(MeetingProtocolError);
      await expect(access(join(harness.dir, 'meet1', 'turn-1', 'chair-synthesis.md'))).rejects.toThrow();
      expect((await harness.service.getSession(created.sessionId)).status).toBe('open');
    } finally {
      await harness.cleanup();
    }
  });
});

function interactive(prefix: string): string {
  return [prefix, interactiveBody()].filter((part) => part !== '').join('\n');
}

function interactiveBody(): string {
  return ['## Falsifiers', '- real', '## Questions for Founder', '- ask'].join('\n');
}
