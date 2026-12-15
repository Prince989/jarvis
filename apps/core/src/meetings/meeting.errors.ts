export class MeetingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeetingValidationError';
  }
}

export class MeetingNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeetingNotFoundError';
  }
}

export class MeetingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeetingConflictError';
  }
}

export class MeetingProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeetingProtocolError';
  }
}
