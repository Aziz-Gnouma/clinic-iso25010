/**
 * Base class for every error raised by the domain layer.
 * `code` maps to a documented business rule (BR-xx) or a generic category,
 * so the presentation layer can translate it to an HTTP status without string matching.
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BusinessRuleViolation extends DomainError {}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super('VALIDATION', message);
  }
}

export class InvalidStateTransition extends DomainError {
  constructor(entity: string, from: string, to: string) {
    super('STATE_TRANSITION', `${entity} cannot go from ${from} to ${to}`);
  }
}
