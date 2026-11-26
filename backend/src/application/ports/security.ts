import { Actor } from '../shared/actor';

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /**
   * Compares in constant-ish time. When `hash` is null (unknown user) the implementation
   * still runs a full comparison so response time does not reveal which emails exist.
   */
  verify(plain: string, hash: string | null): Promise<boolean>;
}

export interface IssuedToken {
  accessToken: string;
  expiresIn: string;
}

export interface TokenIssuer {
  issue(actor: Actor): Promise<IssuedToken>;
}

export const PASSWORD_HASHER = Symbol('PasswordHasher');
export const TOKEN_ISSUER = Symbol('TokenIssuer');
