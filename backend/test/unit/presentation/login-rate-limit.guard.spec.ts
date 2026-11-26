import { ExecutionContext, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoginRateLimitGuard } from '../../../src/presentation/http/shared/login-rate-limit.guard';

const contextFrom = (ip: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ ip }) }) }) as unknown as ExecutionContext;

describe('LoginRateLimitGuard (SEC-03)', () => {
  const guard = () => new LoginRateLimitGuard({ getOrThrow: () => 20 } as unknown as ConfigService);

  afterEach(() => jest.useRealTimers());

  it('allows 20 attempts per minute per IP, then answers 429', () => {
    const g = guard();
    for (let i = 0; i < 20; i += 1) expect(g.canActivate(contextFrom('1.1.1.1'))).toBe(true);
    let error: unknown;
    try {
      g.canActivate(contextFrom('1.1.1.1'));
    } catch (e) {
      error = e;
    }
    expect((error as HttpException).getStatus()).toBe(429);
  });

  it('counts each IP separately and resets after the window', () => {
    jest.useFakeTimers();
    const g = guard();
    for (let i = 0; i < 20; i += 1) g.canActivate(contextFrom('1.1.1.1'));
    expect(g.canActivate(contextFrom('2.2.2.2'))).toBe(true);
    jest.advanceTimersByTime(60_000);
    expect(g.canActivate(contextFrom('1.1.1.1'))).toBe(true);
  });
});
