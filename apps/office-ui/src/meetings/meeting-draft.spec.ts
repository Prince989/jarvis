import { describe, expect, it } from 'vitest';
import {
  applyDraft,
  buildCreateRequest,
  meetingDraftErrors,
  presetCrossTeam,
  presetFounder,
  presetTeamInternal,
  type MeetingDraft,
  type SeatDraft,
} from './meeting-draft.js';

const evidence: SeatDraft = {
  seatId: 'evidence',
  role: 'evidence',
  departmentId: 'shiadata',
  model: 'flash',
  directive: 'Hold the evidence bar.',
};

describe('meeting draft', () => {
  it('builds a founder-interactive request and locks a shiadata seat plus the chair', () => {
    const founder = buildCreateRequest({ ...presetFounder(), topic: 'Queue', triggerReason: 'Decide.' });
    expect(founder.mode).toBe('founder-interactive');
    expect(founder.trigger).toBe('founder-request');
    expect(founder.convener).toEqual({ kind: 'founder', label: 'Founder', departmentId: 'jarvis' });
    expect(founder.chair.departmentId).toBe('jarvis');
    const locked = applyDraft({
      ...presetCrossTeam(),
      chairModel: 'argon',
      seats: [
        { seatId: 'factory', role: 'factory', departmentId: 'product-factory', model: 'flash', directive: 'Ship.' },
        { ...evidence, model: 'argon' },
      ],
    });
    const request = buildCreateRequest(locked);
    expect(request.chair.model).toBe('hydrogen-high');
    expect(request.chair.departmentId).toBe('jarvis');
    expect(request.seats.find((seat) => seat.seatId === 'evidence')?.model).toBe('hydrogen-high');
    expect(request.convener).toEqual({ kind: 'jarvis', label: 'Jarvis', departmentId: 'jarvis' });
  });

  it('keeps team-internal seats in the session department and locks a shiadata department chair', () => {
    const request = buildCreateRequest({
      ...presetTeamInternal(),
      topic: 'Slice',
      seats: [{ seatId: 'builder', role: 'builder', departmentId: 'jarvis', model: 'flash', directive: 'Slice.' }],
    });
    expect(request.mode).toBe('team-internal');
    expect(request.seats.every((seat) => seat.departmentId === 'product-factory')).toBe(true);
    expect(request.chair.departmentId).toBe('product-factory');
    expect(request.convener.kind).toBe('team-lead');
    const switched = applyDraft({
      mode: 'jarvis-cross-team',
      departmentId: 'product-factory',
      trigger: 'team-sync',
      triggerReason: 'Align.',
      topic: 'Queue',
      chairModel: 'argon',
      seats: [evidence, { seatId: 'factory', role: 'factory', departmentId: 'product-factory', model: 'argon', directive: 'Ship.' }],
    });
    expect(switched.trigger).toBe('issue-detected');
    expect(switched.chairModel).toBe('hydrogen-high');
    expect(switched.seats[0]?.model).toBe('hydrogen-high');
    const departmentLock = applyDraft({ ...presetFounder(), departmentId: 'shiadata', chairModel: 'flash' });
    expect(departmentLock.chairModel).toBe('hydrogen-high');
    expect(departmentLock.seats[0]?.departmentId).toBe('product-factory');
    expect(departmentLock.seats[0]?.model).toBe('argon');
  });

  it('rejects short cross-team rosters, duplicate ids, and unsafe ids', () => {
    const short = draft(presetCrossTeam(), { seats: [evidence] });
    expect(meetingDraftErrors({ ...short, topic: 'Queue', triggerReason: 'Align.' })).toContain(
      'Cross-team meetings need at least 2 seats.',
    );
    const unsafe = draft(presetFounder(), {
      topic: ' ',
      triggerReason: '',
      seats: [
        { seatId: 'Seat A', role: '', departmentId: 'jarvis', model: 'argon', directive: '' },
        { seatId: 'Seat A', role: 'critic', departmentId: 'jarvis', model: 'argon', directive: 'Go.' },
      ],
    });
    const errors = meetingDraftErrors(unsafe, 'Seat A');
    expect(errors).toContain('Topic is required.');
    expect(errors).toContain('Trigger reason is required.');
    expect(errors).toContain('Session id must be a lowercase safe id: Seat A.');
    expect(errors).toContain('Seat id must be a lowercase safe id: Seat A.');
    expect(errors).toContain('Duplicate seat id: Seat A.');
    expect(errors).toContain('Seat role is required: Seat A.');
    expect(errors).toContain('Seat directive is required: Seat A.');
  });
});

function draft(base: MeetingDraft, patch: Partial<MeetingDraft>): MeetingDraft {
  return { ...base, ...patch };
}
