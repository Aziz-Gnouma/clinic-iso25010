import { UserAccount } from './user-account';

export interface UserAccountRepository {
  findByEmail(email: string): Promise<UserAccount | null>;
  /** Persists the login-related state (failed attempts, lock). */
  saveLoginState(account: UserAccount): Promise<void>;
}

export const USER_ACCOUNT_REPOSITORY = Symbol('UserAccountRepository');
