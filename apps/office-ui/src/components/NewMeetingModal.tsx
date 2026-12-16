import { useState, type ReactElement } from 'react';
import { DEPARTMENT_IDS, EXECUTION_MODEL_TIERS, type CreateMeetingRequest, type DepartmentId, type ExecutionModelTier, type MeetingMode } from '@jarvis/shared';
import { SeatFields } from './SeatFields.js';
import {
  applyDraft,
  buildCreateRequest,
  meetingDraftErrors,
  presetCrossTeam,
  presetFounder,
  presetTeamInternal,
  triggersFor,
  type MeetingDraft,
} from '../meetings/meeting-draft.js';

export function NewMeetingModal(props: {
  readonly onClose: () => void;
  readonly onCreate: (request: CreateMeetingRequest) => Promise<void>;
  readonly serverError?: string;
  readonly busy: boolean;
}): ReactElement {
  const [draft, setDraft] = useState<MeetingDraft>(presetFounder());
  const [errors, setErrors] = useState<readonly string[]>([]);
  const locked = draft.departmentId === 'shiadata' || draft.seats.some((seat) => seat.departmentId === 'shiadata');

  function edit(next: MeetingDraft): void {
    setDraft(applyDraft(next));
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="New meeting">
      <form
        className="modal-card"
        onSubmit={(event) => {
          event.preventDefault();
          const found = meetingDraftErrors(draft);
          setErrors(found);
          if (found.length > 0) return;
          void props.onCreate(buildCreateRequest(draft));
        }}
      >
        <h2>New meeting</h2>
        <div className="presets">
          <button type="button" onClick={() => setDraft(presetFounder())}>Founder + Team + Jarvis</button>
          <button type="button" onClick={() => setDraft(presetCrossTeam())}>Jarvis Cross-Team Alignment</button>
          <button type="button" onClick={() => setDraft(presetTeamInternal())}>Team Internal Sync</button>
        </div>
        <label>Mode
          <select value={draft.mode} onChange={(event) => edit({ ...draft, mode: asMode(event.target.value) })}>
            <option value="founder-interactive">Founder + Team + Jarvis</option>
            <option value="jarvis-cross-team">Jarvis Cross-Team Alignment</option>
            <option value="team-internal">Team Internal Sync</option>
          </select>
        </label>
        <label>Department
          <select value={draft.departmentId} onChange={(event) => edit({ ...draft, departmentId: asDepartment(event.target.value) })}>
            {DEPARTMENT_IDS.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </label>
        <label>Topic
          <input dir="auto" value={draft.topic} onChange={(event) => edit({ ...draft, topic: event.target.value })} required />
        </label>
        <label>Trigger
          <select value={draft.trigger} onChange={(event) => edit({ ...draft, trigger: asTrigger(draft.mode, event.target.value) })}>
            {triggersFor(draft.mode).map((trigger) => <option key={trigger} value={trigger}>{trigger}</option>)}
          </select>
        </label>
        <label>Trigger reason
          <input dir="auto" value={draft.triggerReason} onChange={(event) => edit({ ...draft, triggerReason: event.target.value })} required />
        </label>
        <label>Chair model
          <select value={draft.chairModel} disabled={locked} onChange={(event) => edit({ ...draft, chairModel: asModel(event.target.value) })}>
            {EXECUTION_MODEL_TIERS.map((model) => <option key={model} value={model}>{model}</option>)}
          </select>
        </label>
        {locked ? <p className="lock">shiadata is in this meeting. That seat and the chair stay on hydrogen-high.</p> : null}
        <SeatFields draft={draft} locked={locked} onChange={(seats) => edit({ ...draft, seats })} />
        {errors.length > 0 ? (
          <ul className="error">
            {errors.map((item, index) => <li key={`${item}-${index}`} dir="auto">{item}</li>)}
          </ul>
        ) : null}
        {props.serverError !== undefined && props.serverError !== '' ? <p className="error">{props.serverError}</p> : null}
        <div className="row">
          <button type="button" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={props.busy}>Create meeting</button>
        </div>
      </form>
    </div>
  );
}

function asMode(value: string): MeetingMode {
  if (value === 'founder-interactive' || value === 'jarvis-cross-team' || value === 'team-internal') return value;
  return 'founder-interactive';
}

function asDepartment(value: string): DepartmentId {
  const found = DEPARTMENT_IDS.find((item) => item === value);
  return found ?? 'jarvis';
}

function asModel(value: string): ExecutionModelTier {
  const found = EXECUTION_MODEL_TIERS.find((item) => item === value);
  return found ?? 'argon';
}

function asTrigger(mode: MeetingMode, value: string): MeetingDraft['trigger'] {
  const found = triggersFor(mode).find((item) => item === value);
  return found ?? triggersFor(mode)[0] ?? 'founder-request';
}
