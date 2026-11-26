export class ApplicationError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'FORBIDDEN' | 'UNAUTHORIZED',
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends ApplicationError {
  constructor(entity: string, id: string) {
    super('NOT_FOUND', `${entity} ${id} not found`);
  }
}

export class UnauthorizedError extends ApplicationError {
  constructor(message = 'Invalid email or password') {
    super('UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends ApplicationError {
  constructor(message = 'You are not allowed to perform this action') {
    super('FORBIDDEN', message);
  }
}
