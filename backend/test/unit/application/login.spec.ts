import { LoginUseCase } from '../../../src/application/auth/login.use-case';
import { MAX_FAILED_LOGINS, UserAccount } from '../../../src/domain/identity/user-account';
import { Role } from '../../../src/domain/shared/role';
import { FakeHasher, FakeTokens, FixedClock, InMemoryAuditLog, InMemoryUnitOfWork, InMemoryUserAccounts } from '../../support/in-memory';

describe('LoginUseCase (SEC-01 lockout, uniform errors, audit)', () => {
  let users: InMemoryUserAccounts;
  let hasher: FakeHasher;
  let audit: InMemoryAuditLog;
  let clock: FixedClock;
  let login: LoginUseCase;

  const account = (overrides: Partial<Parameters<typeof UserAccount.restore>[0]> = {}) =>
    UserAccount.restore({
      id: 'u-1',
      email: 'dr@clinic.tn',
      fullName: 'Dr Test',
      passwordHash: 'hashed:Secret#2026!',
      role: Role.DOCTOR,
      isActive: true,
      failedLoginCount: 0,
      lockedUntil: null,
      doctorId: 'doc-1',
      patientId: null,
      ...overrides,
    });
  const attempt = (password: string, email = 'dr@clinic.tn') => login.execute({ email, password });

  beforeEach(() => {
    users = new InMemoryUserAccounts();
    hasher = new FakeHasher();
    audit = new InMemoryAuditLog();
    clock = new FixedClock();
    users.rows.set('u-1', account());
    login = new LoginUseCase({ users, hasher, audit, clock, tokens: new FakeTokens(), uow: new InMemoryUnitOfWork([audit]) });
  });

  it('returns a token and the user profile, case-insensitive on email', async () => {
    const result = await attempt('Secret#2026!', '  DR@Clinic.tn ');
    expect(result).toMatchObject({ accessToken: 'token-for-u-1', user: { role: Role.DOCTOR, doctorId: 'doc-1' } });
    expect(audit.actions()).toEqual(['LOGIN_SUCCEEDED']);
  });

  it('gives the same error for unknown email and wrong password, and still hashes for unknown emails', async () => {
    const unknown = await attempt('x', 'nobody@clinic.tn').catch((e) => e);
    const wrong = await attempt('wrong').catch((e) => e);
    expect(unknown).toMatchObject({ code: 'UNAUTHORIZED', message: wrong.message });
    expect(hasher.dummyComparisons).toBe(1);
    expect(audit.entries.map((e) => e.details?.reason)).toEqual(['unknown_email', 'bad_password']);
  });

  it(`locks the account after ${MAX_FAILED_LOGINS} failures, even with the right password, and keeps the audit`, async () => {
    for (let i = 0; i < MAX_FAILED_LOGINS; i += 1) await expect(attempt('wrong')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(attempt('Secret#2026!')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(users.rows.get('u-1')?.isLocked(clock.now())).toBe(true);
    expect(audit.entries.at(-1)?.details).toEqual({ reason: 'locked_or_inactive' });
    expect(audit.actions().filter((a) => a === 'LOGIN_FAILED')).toHaveLength(MAX_FAILED_LOGINS + 1);
  });

  it('unlocks automatically after 15 minutes', async () => {
    users.rows.set('u-1', account({ lockedUntil: new Date(clock.now().getTime() + 60_000) }));
    await expect(attempt('Secret#2026!')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    clock.current = new Date(clock.now().getTime() + 15 * 60_000);
    await expect(attempt('Secret#2026!')).resolves.toBeDefined();
  });

  it('refuses a deactivated account', async () => {
    users.rows.set('u-1', account({ isActive: false }));
    await expect(attempt('Secret#2026!')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('resets the failure counter after a success', async () => {
    await attempt('wrong').catch(() => undefined);
    await attempt('Secret#2026!');
    expect(users.rows.get('u-1')?.failedLoginCount).toBe(0);
  });
});
