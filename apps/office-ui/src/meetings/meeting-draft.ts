import {
  SHIADATA_POLICY,
  type CreateMeetingRequest,
  type DepartmentId,
  type ExecutionModelTier,
  type MeetingMode,
  type MeetingSessionView,
  type MeetingTrigger,
} from '@jarvis/shared';

export interface SeatDraft {
  readonly seatId: string;
  readonly role: string;
  readonly departmentId: DepartmentId;
  readonly model: ExecutionModelTier;
  readonly directive: string;
}

export interface MeetingDraft {
  readonly mode: MeetingMode;
  readonly departmentId: DepartmentId;
  readonly trigger: MeetingTrigger;
  readonly triggerReason: string;
  readonly topic: string;
  readonly chairModel: ExecutionModelTier;
  readonly seats: readonly SeatDraft[];
}

const CROSS_TRIGGERS: readonly MeetingTrigger[] = ['issue-detected', 'cross-team-alignment', 'handoff'];
const TEAM_TRIGGERS: readonly MeetingTrigger[] = ['team-sync', 'issue-detected', 'handoff'];

export function presetFounder(): MeetingDraft {
  return applyDraft({
    mode: 'founder-interactive',
    departmentId: 'jarvis',
    trigger: 'founder-request',
    triggerReason: 'Founder opened a working session.',
    topic: '',
    chairModel: 'hydrogen-high',
    seats: [seat('critic', 'product-factory', 'argon', 'Attack weak assumptions.')],
  });
}

export function presetCrossTeam(): MeetingDraft {
  return applyDraft({
    mode: 'jarvis-cross-team',
    departmentId: 'jarvis',
    trigger: 'issue-detected',
    triggerReason: 'Teams are solving different problems.',
    topic: '',
    chairModel: 'hydrogen-high',
    seats: [
      seat('factory', 'product-factory', 'argon', 'Own the product consequence.'),
      seat('evidence', 'shiadata', 'hydrogen-high', 'Hold the evidence bar.'),
    ],
  });
}

export function presetTeamInternal(): MeetingDraft {
  return applyDraft({
    mode: 'team-internal',
    departmentId: 'product-factory',
    trigger: 'team-sync',
    triggerReason: 'The team needs one next step.',
    topic: '',
    chairModel: 'argon',
    seats: [seat('builder', 'product-factory', 'flash', 'Name the smallest next slice.')],
  });
}

export function triggersFor(mode: MeetingMode): readonly MeetingTrigger[] {
  if (mode === 'founder-interactive') return ['founder-request'];
  if (mode === 'jarvis-cross-team') return CROSS_TRIGGERS;
  return TEAM_TRIGGERS;
}

export function applyDraft(draft: MeetingDraft): MeetingDraft {
  const trigger = triggersFor(draft.mode).some((item) => item === draft.trigger)
    ? draft.trigger
    : triggersFor(draft.mode)[0] ?? 'founder-request';
  const seats = draft.mode === 'team-internal'
    ? draft.seats.map((item) => ({ ...item, departmentId: draft.departmentId }))
    : draft.seats;
  return lockShiadata({ ...draft, trigger, seats });
}

export function lockShiadata(draft: MeetingDraft): MeetingDraft {
  const involved = draft.departmentId === 'shiadata' || draft.seats.some((seat) => seat.departmentId === 'shiadata');
  return {
    ...draft,
    chairModel: involved ? SHIADATA_POLICY.model : draft.chairModel,
    seats: draft.seats.map((seat) =>
      seat.departmentId === 'shiadata' ? { ...seat, model: SHIADATA_POLICY.model } : seat,
    ),
  };
}

const SAFE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function meetingDraftErrors(draft: MeetingDraft, sessionId?: string): readonly string[] {
  const ready = applyDraft(draft);
  const errors: string[] = [];
  if (ready.topic.trim() === '') errors.push('Topic is required.');
  if (ready.triggerReason.trim() === '') errors.push('Trigger reason is required.');
  if (sessionId !== undefined && !SAFE_ID.test(sessionId)) errors.push(`Session id must be a lowercase safe id: ${sessionId}.`);
  if (ready.mode === 'jarvis-cross-team' && ready.seats.length < 2) {
    errors.push('Cross-team meetings need at least 2 seats.');
  }
  if (ready.seats.length < 1) errors.push('Add at least one seat.');
  const seen = new Set<string>();
  for (const item of ready.seats) {
    if (!SAFE_ID.test(item.seatId)) errors.push(`Seat id must be a lowercase safe id: ${item.seatId}.`);
    if (seen.has(item.seatId)) errors.push(`Duplicate seat id: ${item.seatId}.`);
    seen.add(item.seatId);
    if (item.role.trim() === '') errors.push(`Seat role is required: ${item.seatId}.`);
    if (item.directive.trim() === '') errors.push(`Seat directive is required: ${item.seatId}.`);
  }
  return errors;
}

export function buildCreateRequest(draft: MeetingDraft): CreateMeetingRequest {
  const ready = applyDraft(draft);
  const chairDepartment: DepartmentId = ready.mode === 'team-internal' ? ready.departmentId : 'jarvis';
  return {
    mode: ready.mode,
    departmentId: ready.departmentId,
    convener: convenerFor(ready),
    trigger: ready.trigger,
    triggerReason: ready.triggerReason,
    topic: ready.topic,
    chair: { role: 'Chair', departmentId: chairDepartment, model: ready.chairModel },
    seats: ready.seats,
  };
}

export function sessionLocksShiadata(session: MeetingSessionView): boolean {
  return (
    session.departmentId === 'shiadata' ||
    session.chair.departmentId === 'shiadata' ||
    session.seats.some((seat) => seat.departmentId === 'shiadata')
  );
}

export function modeLabel(mode: MeetingMode): string {
  if (mode === 'founder-interactive') return 'Interactive';
  if (mode === 'jarvis-cross-team') return 'Jarvis Cross-Team';
  return 'Team Internal';
}

function convenerFor(draft: MeetingDraft): CreateMeetingRequest['convener'] {
  if (draft.mode === 'jarvis-cross-team') return { kind: 'jarvis', label: 'Jarvis', departmentId: 'jarvis' };
  if (draft.mode === 'team-internal') return { kind: 'team-lead', label: 'Team Lead', departmentId: draft.departmentId };
  return { kind: 'founder', label: 'Founder', departmentId: draft.departmentId };
}

function seat(seatId: string, departmentId: DepartmentId, model: ExecutionModelTier, directive: string): SeatDraft {
  return { seatId, role: seatId, departmentId, model, directive };
}
