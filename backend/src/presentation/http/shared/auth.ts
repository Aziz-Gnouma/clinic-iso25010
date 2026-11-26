import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { Actor } from '../../../application/shared/actor';
import { Role } from '../../../domain/shared/role';
import { JwtClaims } from '../../../infrastructure/security/security.adapters';

const IS_PUBLIC = 'isPublic';
const ROLES = 'roles';

/** Opt-out of authentication (login, health). Everything else requires a valid JWT by default. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Coarse role check at the edge. Fine-grained ownership is checked again in the use cases. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export type AuthenticatedRequest = Request & { actor?: Actor };

export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): Actor => {
  const actor = ctx.switchToHttp().getRequest<AuthenticatedRequest>().actor;
  if (!actor) throw new UnauthorizedException();
  return actor;
});

const ROLE_VALUES = new Set<string>(Object.values(Role));

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Missing bearer token');

    const claims = await this.jwt.verifyAsync<JwtClaims>(token).catch(() => {
      throw new UnauthorizedException('Invalid or expired token');
    });
    if (!ROLE_VALUES.has(claims.role)) throw new UnauthorizedException('Invalid token claims');

    request.actor = { userId: claims.sub, role: claims.role, doctorId: claims.doctorId, patientId: claims.patientId };
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [context.getHandler(), context.getClass()]);
    if (!roles || roles.length === 0) return true;
    const actor = context.switchToHttp().getRequest<AuthenticatedRequest>().actor;
    if (!actor || !roles.includes(actor.role)) throw new ForbiddenException('Insufficient role');
    return true;
  }
}
