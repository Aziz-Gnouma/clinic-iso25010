import { Inject, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AUDIT_LOG, AuditLog } from '../../application/ports/audit-log';
import { PASSWORD_HASHER, PasswordHasher } from '../../application/ports/security';
import { NotFoundError } from '../../application/shared/application-error';
import { Actor } from '../../application/shared/actor';
import { DomainError, ValidationError } from '../../domain/shared/domain-error';
import { translatePersistenceError } from '../persistence/persistence-errors';
import { PrismaService } from '../persistence/prisma.service';
import { Page, PageRequest, skipOf } from '../queries/pagination';

export interface CreateUserInput {
  email: string;
  fullName: string;
  password: string;
  role: Role;
  licenseNumber?: string;
  specialtyIds?: string[];
  patientId?: string;
}

export interface UpdateUserInput {
  fullName?: string;
  isActive?: boolean;
  unlock?: boolean;
}

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  lockedUntil: true,
  createdAt: true,
  doctor: { select: { id: true, licenseNumber: true } },
  patient: { select: { id: true } },
} satisfies Prisma.UserSelect;

/** User management (ADMIN only). Never returns password hashes. */
@Injectable()
export class UserAdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(AUDIT_LOG) private readonly audit: AuditLog,
  ) {}

  async list(filters: { role?: Role; q?: string }, paging: PageRequest): Promise<Page<Prisma.UserGetPayload<{ select: typeof USER_SELECT }>>> {
    const where: Prisma.UserWhereInput = {
      role: filters.role,
      OR: filters.q
        ? [{ email: { contains: filters.q, mode: 'insensitive' } }, { fullName: { contains: filters.q, mode: 'insensitive' } }]
        : undefined,
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: USER_SELECT, orderBy: { fullName: 'asc' }, skip: skipOf(paging), take: paging.pageSize }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, ...paging };
  }

  async create(actor: Actor, input: CreateUserInput) {
    assertRoleSpecificFields(input);
    const passwordHash = await this.hasher.hash(input.password);
    const id = randomUUID();
    try {
      return await this.prisma.inTransaction(async () => {
        const db = this.prisma.db();
        await db.user.create({ data: { id, email: input.email.trim().toLowerCase(), fullName: input.fullName.trim(), role: input.role, passwordHash } });
        await this.attachProfile(id, input);
        await this.audit.record({ actorId: actor.userId, action: 'USER_CREATED', entityType: 'User', entityId: id, at: new Date(), details: { role: input.role } });
        return db.user.findUniqueOrThrow({ where: { id }, select: USER_SELECT });
      });
    } catch (error) {
      return translatePersistenceError(error);
    }
  }

  async update(actor: Actor, id: string, input: UpdateUserInput) {
    if (id === actor.userId && input.isActive === false) {
      throw new DomainError('SELF_LOCKOUT', 'You cannot deactivate your own account');
    }
    return this.prisma.inTransaction(async () => {
      const existing = await this.prisma.db().user.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw new NotFoundError('User', id);
      const user = await this.prisma.db().user.update({
        where: { id },
        data: {
          fullName: input.fullName?.trim(),
          isActive: input.isActive,
          ...(input.unlock ? { lockedUntil: null, failedLoginCount: 0 } : {}),
        },
        select: USER_SELECT,
      });
      await this.audit.record({ actorId: actor.userId, action: 'USER_UPDATED', entityType: 'User', entityId: id, at: new Date(), details: { isActive: user.isActive } });
      return user;
    });
  }

  private async attachProfile(userId: string, input: CreateUserInput): Promise<void> {
    const db = this.prisma.db();
    if (input.role === Role.DOCTOR) {
      await db.doctor.create({
        data: {
          id: randomUUID(),
          userId,
          licenseNumber: input.licenseNumber!.trim(),
          specialties: { create: (input.specialtyIds ?? []).map((specialtyId) => ({ specialtyId })) },
        },
      });
    }
    if (input.role === Role.PATIENT) {
      const linked = await db.patient.updateMany({ where: { id: input.patientId, userId: null }, data: { userId } });
      if (linked.count === 0) throw new ValidationError('Patient does not exist or already has an account');
    }
  }
}

function assertRoleSpecificFields(input: CreateUserInput): void {
  if (input.role === Role.DOCTOR && !input.licenseNumber?.trim()) {
    throw new ValidationError('A doctor account requires a license number');
  }
  if (input.role === Role.PATIENT && !input.patientId) {
    throw new ValidationError('A patient account must be linked to a patient record');
  }
}
