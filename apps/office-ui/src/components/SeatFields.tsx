import type { ReactElement } from 'react';
import { DEPARTMENT_IDS, EXECUTION_MODEL_TIERS, type DepartmentId, type ExecutionModelTier } from '@jarvis/shared';
import type { MeetingDraft, SeatDraft } from '../meetings/meeting-draft.js';

export function SeatFields(props: {
  readonly draft: MeetingDraft;
  readonly locked: boolean;
  readonly onChange: (seats: readonly SeatDraft[]) => void;
}): ReactElement {
  function update(index: number, patch: Partial<SeatDraft>): void {
    props.onChange(props.draft.seats.map((seat, seatIndex) => (seatIndex === index ? { ...seat, ...patch } : seat)));
  }

  return (
    <div className="stack">
      {props.draft.seats.map((seat, index) => (
        <div key={`${seat.seatId}-${index}`} className="seat-edit">
          <input dir="auto" value={seat.seatId} aria-label="Seat id" onChange={(event) => update(index, { seatId: event.target.value })} />
          <input dir="auto" value={seat.role} aria-label="Role" onChange={(event) => update(index, { role: event.target.value })} />
          <select
            aria-label="Seat department"
            value={seat.departmentId}
            disabled={props.draft.mode === 'team-internal'}
            onChange={(event) => update(index, { departmentId: asDepartment(event.target.value) })}
          >
            {DEPARTMENT_IDS.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select
            aria-label="Seat model"
            value={seat.model}
            disabled={seat.departmentId === 'shiadata'}
            onChange={(event) => update(index, { model: asModel(event.target.value) })}
          >
            {EXECUTION_MODEL_TIERS.map((model) => <option key={model} value={model}>{model}</option>)}
          </select>
          <input dir="auto" value={seat.directive} aria-label="Directive" onChange={(event) => update(index, { directive: event.target.value })} />
          <button type="button" onClick={() => props.onChange(props.draft.seats.filter((_, seatIndex) => seatIndex !== index))}>
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => props.onChange([...props.draft.seats, blankSeat(props.draft)])}
        disabled={props.locked && props.draft.seats.length >= 5}
      >
        Add seat
      </button>
    </div>
  );
}

function blankSeat(draft: MeetingDraft): SeatDraft {
  const departmentId = draft.mode === 'team-internal' ? draft.departmentId : 'jarvis';
  return {
    seatId: `seat-${draft.seats.length + 1}`,
    role: 'specialist',
    departmentId,
    model: departmentId === 'shiadata' ? 'hydrogen-high' : 'argon',
    directive: 'Critique the proposal.',
  };
}

function asDepartment(value: string): DepartmentId {
  if (DEPARTMENT_IDS.some((item) => item === value)) return matchDepartment(value);
  return 'jarvis';
}

function matchDepartment(value: string): DepartmentId {
  const found = DEPARTMENT_IDS.find((item) => item === value);
  return found ?? 'jarvis';
}

function asModel(value: string): ExecutionModelTier {
  const found = EXECUTION_MODEL_TIERS.find((item) => item === value);
  return found ?? 'argon';
}
