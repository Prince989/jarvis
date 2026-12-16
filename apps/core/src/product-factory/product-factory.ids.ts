import { ProductFactoryValidationError } from './product-factory.errors.js';

const SAFE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function assertSafeProductId(value: unknown, label: string): string {
  if (typeof value !== 'string' || !SAFE_ID.test(value)) {
    throw new ProductFactoryValidationError(`Invalid ${label}.`);
  }
  return value;
}
