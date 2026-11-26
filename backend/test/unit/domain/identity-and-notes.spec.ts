import { LOCK_DURATION_MINUTES, MAX_FAILED_LOGINS, UserAccount } from '../../../src/domain/identity/user-account';
import { TimeSlot } from '../../../src/domain/scheduling/time-slot';
import { Role } from '../../../src/domain/shared/role';
import { expectViolation, NOW } from '../../support/domain-builders';

describe('UserAccount (SEC-01)', () => {
  const fresh = () =>
    UserAccount.restore({
      id: 'u', email: 'e@x.tn', fullName: 'E', passwordHash: 'h', role: Role.ADMIN,
      isActive: true, failedLoginCount: 0, lockedUntil: null, doctorId: null, patientId: null,
    });

  it(`locks for ${LOCK_DURATION_MINUTES} minutes at the ${MAX_FAILED_LOGINS}th failure`, () => {
    const user = fresh();
    for (let i = 1; i < MAX_FAILED_LOGINS; i += 1) user.registerFailedLogin(NOW);
    expect(user.isLocked(NOW)).toBe(false);
    user.registerFailedLogin(NOW);
    expect(user.isLocked(NOW)).toBe(true);
    expect(user.lockedUntil?.getTime()).toBe(NOW.getTime() + LOCK_DURATION_MINUTES * 60_000);
    expect(user.isLocked(new Date(NOW.getTime() + LOCK_DURATION_MINUTES * 60_000))).toBe(false);
  });

  it('clears the counter and lock on success', () => {
    const user = fresh();
    user.registerFailedLogin(NOW);
    user.registerSuccessfulLogin();
    expect(user.failedLoginCount).toBe(0);
    expect(user.canAttemptLogin(NOW)).toBe(true);
  });
});

describe('TimeSlot.fromStored', () => {
  it('rehydrates any stored range but refuses an inverted one', () => {
    const start = new Date('2026-11-16T09:07:00Z');
    expect(TimeSlot.fromStored(start, new Date('2026-11-16T09:37:00Z')).durationMinutes).toBe(30);
    expectViolation(() => TimeSlot.fromStored(start, start), 'VALIDATION');
  });
});
