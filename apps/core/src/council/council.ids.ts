import { CouncilValidationError } from './council.errors.js';

const SAFE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function assertSafeCouncilId(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !SAFE_ID.test(value)) {
    throw new CouncilValidationError(`Invalid ${label}.`);
  }
}
