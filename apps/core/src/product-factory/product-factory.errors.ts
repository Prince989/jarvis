export class ProductFactoryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductFactoryValidationError';
  }
}

export class ProductFactoryNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductFactoryNotFoundError';
  }
}

export class ProductFactoryConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductFactoryConflictError';
  }
}

export class ProductFactoryProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductFactoryProtocolError';
  }
}

export class ProductFactoryExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductFactoryExecutionError';
  }
}
