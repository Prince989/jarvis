import { MeetingValidationError } from './meeting.errors.js';

const SAFE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function assertSafeMeetingId(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !SAFE_ID.test(value)) {
    throw new MeetingValidationError(`Invalid ${label}.`);
  }
}
