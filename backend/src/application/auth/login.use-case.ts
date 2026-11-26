import { UserAccount } from '../../domain/identity/user-account';
import { UserAccountRepository } from '../../domain/identity/user-account.repository';
import { Role } from '../../domain/shared/role';
import { AuditEntry, AuditLog } from '../ports/audit-log';
import { Clock } from '../ports/clock';
import { IssuedToken, PasswordHasher, TokenIssuer } from '../ports/security';
import { UnitOfWork } from '../ports/unit-of-work';
import { UnauthorizedError } from '../shared/application-error';

export interface LoginDeps {
  users: UserAccountRepository;
  hasher: PasswordHasher;
  tokens: TokenIssuer;
  clock: Clock;
  audit: AuditLog;
  uow: UnitOfWork;
}

export interface LoginResult extends IssuedToken {
  user: { id: string; email: string; fullName: string; role: Role; doctorId: string | null; patientId: string | null };
}

type Attempt = { ok: true; account: UserAccount } | { ok: false };

/**
 * Authenticates a user (SEC-01 lockout, uniform error message, audit of every attempt).
 * The failure is thrown *after* the transaction commits, so the failed-attempt counter
 * and the LOGIN_FAILED audit entry are persisted instead of being rolled back.
 */
export class LoginUseCase {
  constructor(private readonly deps: LoginDeps) {}

  async execute(command: { email: string; password: string }): Promise<LoginResult> {
    const email = command.email.trim().toLowerCase();
    const now = this.deps.clock.now();
    const attempt = await this.deps.uow.run(() => this.attempt(email, command.password, now));
    if (!attempt.ok) throw new UnauthorizedError();

    const { account } = attempt;
    const token = await this.deps.tokens.issue({
      userId: account.id,
      role: account.role,
      doctorId: account.doctorId,
      patientId: account.patientId,
    });
    return {
      ...token,
      user: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        doctorId: account.doctorId,
        patientId: account.patientId,
      },
    };
  }

  private async attempt(email: string, password: string, now: Date): Promise<Attempt> {
    const account = await this.deps.users.findByEmail(email);
    if (!account) {
      await this.deps.hasher.verify(password, null);
      await this.audit({ actorId: null, entityId: 'unknown', action: 'LOGIN_FAILED', details: { reason: 'unknown_email' } }, now);
      return { ok: false };
    }
    if (!account.canAttemptLogin(now)) {
      await this.deps.hasher.verify(password, null);
      await this.audit({ actorId: account.id, entityId: account.id, action: 'LOGIN_FAILED', details: { reason: 'locked_or_inactive' } }, now);
      return { ok: false };
    }
    return this.checkPassword(account, password, now);
  }

  private async checkPassword(account: UserAccount, password: string, now: Date): Promise<Attempt> {
    const valid = await this.deps.hasher.verify(password, account.passwordHash);
    if (valid) {
      account.registerSuccessfulLogin();
    } else {
      account.registerFailedLogin(now);
    }
    await this.deps.users.saveLoginState(account);
    await this.audit(
      {
        actorId: account.id,
        entityId: account.id,
        action: valid ? 'LOGIN_SUCCEEDED' : 'LOGIN_FAILED',
        details: valid ? undefined : { reason: 'bad_password', lockedNow: account.isLocked(now) },
      },
      now,
    );
    return valid ? { ok: true, account } : { ok: false };
  }

  private audit(entry: Omit<AuditEntry, 'at' | 'entityType'>, now: Date): Promise<void> {
    return this.deps.audit.record({ ...entry, entityType: 'User', at: now });
  }
}
