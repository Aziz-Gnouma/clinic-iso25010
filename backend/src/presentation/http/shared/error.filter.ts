import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { ApplicationError } from '../../../application/shared/application-error';
import { DomainError } from '../../../domain/shared/domain-error';

const STATUS_BY_CODE: ReadonlyMap<string, number> = new Map([
  ['VALIDATION', HttpStatus.BAD_REQUEST],
  ['UNAUTHORIZED', HttpStatus.UNAUTHORIZED],
  ['FORBIDDEN', HttpStatus.FORBIDDEN],
  ['NOT_FOUND', HttpStatus.NOT_FOUND],
  ['STATE_TRANSITION', HttpStatus.CONFLICT],
  ['DUPLICATE', HttpStatus.CONFLICT],
  ['IN_USE', HttpStatus.CONFLICT],
  ['SELF_LOCKOUT', HttpStatus.CONFLICT],
  ['BR-01', HttpStatus.CONFLICT],
  ['BR-02', HttpStatus.CONFLICT],
  ['BR-07', HttpStatus.CONFLICT],
]);

/** Business rule violations default to 422; unknown technical codes to 400. */
export function httpStatusFor(code: string): number {
  return STATUS_BY_CODE.get(code) ?? (code.startsWith('BR-') ? HttpStatus.UNPROCESSABLE_ENTITY : HttpStatus.BAD_REQUEST);
}

/** http-errors raised by Express middleware flag themselves `expose: true` when safe to show. */
function asExposedClientError(error: unknown): { status: number; message: string } | null {
  const candidate = error as { status?: unknown; expose?: unknown; message?: unknown } | null;
  const status = typeof candidate?.status === 'number' ? candidate.status : 0;
  if (candidate?.expose !== true || status < 400 || status >= 500) return null;
  return { status, message: String(candidate.message) };
}

/**
 * Single translation point from errors to HTTP. Business errors carry their rule code;
 * unexpected errors are logged server-side and never leak stack traces (OWASP A05).
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      response.status(status).json(typeof body === 'string' ? { statusCode: status, message: body } : body);
      return;
    }
    const clientError = asExposedClientError(exception);
    if (clientError) {
      // e.g. body-parser: 413 payload too large, 400 malformed JSON
      response.status(clientError.status).json({ statusCode: clientError.status, message: clientError.message });
      return;
    }
    if (exception instanceof DomainError || exception instanceof ApplicationError) {
      const status = httpStatusFor(exception.code);
      response.status(status).json({ statusCode: status, error: exception.code, message: exception.message });
      return;
    }
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ statusCode: 500, error: 'INTERNAL', message: 'An unexpected error occurred' });
  }
}
