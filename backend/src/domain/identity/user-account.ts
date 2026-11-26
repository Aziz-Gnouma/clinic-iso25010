import { Role } from '../shared/role';

/** SEC-01: after 5 consecutive failed logins the account is locked for 15 minutes. */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_DURATION_MINUTES = 15;

export interface UserAccountProps {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  failedLoginCount: number;
  lockedUntil: Date | null;
  doctorId: string | null;
  patientId: string | null;
}

export class UserAccount {
  private constructor(private props: UserAccountProps) {}

  static restore(props: UserAccountProps): UserAccount {
    return new UserAccount({ ...props });
  }

  get id(): string { return this.props.id; }
  get email(): string { return this.props.email; }
  get fullName(): string { return this.props.fullName; }
  get role(): Role { return this.props.role; }
  get passwordHash(): string { return this.props.passwordHash; }
  get doctorId(): string | null { return this.props.doctorId; }
  get patientId(): string | null { return this.props.patientId; }
  get failedLoginCount(): number { return this.props.failedLoginCount; }
  get lockedUntil(): Date | null { return this.props.lockedUntil; }

  isLocked(now: Date): boolean {
    return this.props.lockedUntil !== null && this.props.lockedUntil.getTime() > now.getTime();
  }

  canAttemptLogin(now: Date): boolean {
    return this.props.isActive && !this.isLocked(now);
  }

  registerFailedLogin(now: Date): void {
    const failures = this.props.failedLoginCount + 1;
    if (failures >= MAX_FAILED_LOGINS) {
      this.props.failedLoginCount = 0;
      this.props.lockedUntil = new Date(now.getTime() + LOCK_DURATION_MINUTES * 60_000);
      return;
    }
    this.props.failedLoginCount = failures;
  }

  registerSuccessfulLogin(): void {
    this.props.failedLoginCount = 0;
    this.props.lockedUntil = null;
  }
}
