import type {
  DepartmentId,
  MeetingConvener,
  MeetingMode,
  MeetingTrigger,
  MeetingTurnRecord,
} from '@jarvis/shared';
import { MeetingProtocolError } from './meeting.errors.js';

export function renderMeetingImplementMarkdown(input: {
  readonly sessionId: string;
  readonly mode: MeetingMode;
  readonly departmentId: DepartmentId;
  readonly convener: MeetingConvener;
  readonly trigger: MeetingTrigger;
  readonly triggerReason: string;
  readonly topic: string;
  readonly turns: readonly MeetingTurnRecord[];
  readonly finalSynthesis: string;
}): string {
  const last = input.turns[input.turns.length - 1];
  if (last === undefined) {
    throw new MeetingProtocolError('Meeting finished without a turn.');
  }
  const lines = [
    '# IMPLEMENT',
    '',
    `- sessionId: ${input.sessionId}`,
    `- mode: ${input.mode}`,
    `- departmentId: ${input.departmentId}`,
    `- convener: ${input.convener.kind} ${input.convener.label}`,
    `- trigger: ${input.trigger}`,
    `- triggerReason: ${input.triggerReason}`,
    `- topic: ${input.topic}`,
    `- turnsCompleted: ${input.turns.length}`,
    '',
    '## Final chair synthesis',
    '',
    input.finalSynthesis.trim(),
    '',
    '## Team Briefings',
    '',
    ...last.teamBriefings.map((item) => `- ${item}`),
    '',
    '## Falsifiers',
    '',
    ...last.falsifiers.map((item) => `- ${item}`),
    '',
    '## Turn artifacts',
    '',
  ];
  for (const turn of input.turns) {
    const seats = turn.seatReplies.map((reply) => reply.artifactPath).join(', ');
    lines.push(`- turn ${turn.turn} opening: ${input.sessionId}/turn-${turn.turn}/opening.md`);
    lines.push(`- turn ${turn.turn} seats: ${seats}`);
    lines.push(`- turn ${turn.turn} chair: ${turn.synthesisArtifactPath}`);
  }
  return `${lines.join('\n')}\n`;
}
