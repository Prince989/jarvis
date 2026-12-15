export class CouncilValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CouncilValidationError';
  }
}

export class CouncilProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CouncilProtocolError';
  }
}

export class CouncilExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CouncilExecutionError';
  }
}
