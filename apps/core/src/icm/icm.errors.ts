export class IcmPathError extends Error {
  constructor(message = 'Path escapes WORKSPACES_DIR.') {
    super(message);
    this.name = 'IcmPathError';
  }
}

export class IcmNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IcmNotFoundError';
  }
}
