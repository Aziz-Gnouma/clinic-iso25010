import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { Clock } from '../../application/ports/clock';
import { IdGenerator } from '../../application/ports/id-generator';
import { IssuedToken, PasswordHasher, TokenIssuer } from '../../application/ports/security';
import { Actor } from '../../application/shared/actor';

/** bcrypt cost 10 = OWASP minimum, ~70 ms per hash with bcryptjs (pure JS, portable). */
export const BCRYPT_COST = 10;

@Injectable()
export class BcryptPasswordHasher implements PasswordHasher {
  private readonly dummyHash = bcrypt.hashSync('timing-equaliser-not-a-real-password', BCRYPT_COST);

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, BCRYPT_COST);
  }

  verify(plain: string, hash: string | null): Promise<boolean> {
    return hash === null ? bcrypt.compare(plain, this.dummyHash).then(() => false) : bcrypt.compare(plain, hash);
  }
}

export interface JwtClaims {
  sub: string;
  role: Actor['role'];
  doctorId: string | null;
  patientId: string | null;
}

export const JWT_ISSUER = 'mediclinic-api';

@Injectable()
export class JwtTokenIssuer implements TokenIssuer {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async issue(actor: Actor): Promise<IssuedToken> {
    const claims: JwtClaims = {
      sub: actor.userId,
      role: actor.role,
      doctorId: actor.doctorId,
      patientId: actor.patientId,
    };
    const accessToken = await this.jwt.signAsync(claims);
    return { accessToken, expiresIn: this.config.getOrThrow<string>('JWT_TTL') };
  }
}

@Injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

@Injectable()
export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
