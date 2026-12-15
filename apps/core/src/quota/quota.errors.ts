import { SHIADATA_POLICY } from '@jarvis/shared';

export class ShiadataPolicyViolationError extends Error {
  readonly requestedModel: string;

  constructor(requestedModel: string) {
    super(`shiadata cannot run on ${requestedModel}. Required model is ${SHIADATA_POLICY.model}.`);
    this.name = 'ShiadataPolicyViolationError';
    this.requestedModel = requestedModel;
  }
}

export class QuotaSnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuotaSnapshotError';
  }
}
