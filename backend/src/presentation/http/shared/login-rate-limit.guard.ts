import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

const WINDOW_MS = 60_000;

/**
 * SEC-03: per-IP fixed-window limit on login attempts (brute force / credential stuffing).
 * Complements the per-account lockout (SEC-01). In-memory: fine for a single API instance.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();
  private readonly limit: number;

  constructor(config: ConfigService) {
    this.limit = config.getOrThrow<number>('LOGIN_RATE_LIMIT');
  }

  canActivate(context: ExecutionContext): boolean {
    const ip = context.switchToHttp().getRequest<Request>().ip ?? 'unknown';
    const now = Date.now();
    const entry = this.hits.get(ip);

    if (!entry || now - entry.windowStart >= WINDOW_MS) {
      this.hits.set(ip, { windowStart: now, count: 1 });
      this.evictExpired(now);
      return true;
    }
    entry.count += 1;
    if (entry.count > this.limit) {
      throw new HttpException('Too many login attempts, try again in a minute', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }

  private evictExpired(now: number): void {
    if (this.hits.size < 10_000) return;
    for (const [ip, entry] of this.hits) {
      if (now - entry.windowStart >= WINDOW_MS) this.hits.delete(ip);
    }
  }
}
