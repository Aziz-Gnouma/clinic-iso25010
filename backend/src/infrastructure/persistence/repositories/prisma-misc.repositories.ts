import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditEntry, AuditLog } from '../../../application/ports/audit-log';
import { DoctorDirectory, MedicationCatalog } from '../../../application/ports/directories';
import { UnitOfWork } from '../../../application/ports/unit-of-work';
import { UserAccount } from '../../../domain/identity/user-account';
import { UserAccountRepository } from '../../../domain/identity/user-account.repository';
import { ConsultationNote } from '../../../domain/scheduling/consultation-note';
import { ConsultationNoteRepository } from '../../../domain/scheduling/consultation-note.repository';
import { Role } from '../../../domain/shared/role';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.prisma.inTransaction(work);
  }
}

@Injectable()
export class PrismaAuditLog implements AuditLog {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.prisma.db().auditLog.create({
      data: {
        id: randomUUID(),
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        at: entry.at,
        details: (entry.details ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }
}

@Injectable()
export class PrismaUserAccountRepository implements UserAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<UserAccount | null> {
    const row = await this.prisma.db().user.findUnique({
      where: { email },
      include: { doctor: { select: { id: true } }, patient: { select: { id: true } } },
    });
    if (!row) return null;
    return UserAccount.restore({
      id: row.id,
      email: row.email,
      fullName: row.fullName,
      passwordHash: row.passwordHash,
      role: row.role as Role,
      isActive: row.isActive,
      failedLoginCount: row.failedLoginCount,
      lockedUntil: row.lockedUntil,
      doctorId: row.doctor?.id ?? null,
      patientId: row.patient?.id ?? null,
    });
  }

  async saveLoginState(account: UserAccount): Promise<void> {
    await this.prisma.db().user.update({
      where: { id: account.id },
      data: { failedLoginCount: account.failedLoginCount, lockedUntil: account.lockedUntil },
    });
  }
}

@Injectable()
export class PrismaConsultationNoteRepository implements ConsultationNoteRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(note: ConsultationNote): Promise<void> {
    await this.prisma.db().consultationNote.create({ data: { ...note.props } });
  }
}

@Injectable()
export class PrismaDoctorDirectory implements DoctorDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async exists(doctorId: string): Promise<boolean> {
    const count = await this.prisma.db().doctor.count({ where: { id: doctorId, user: { isActive: true } } });
    return count > 0;
  }
}

@Injectable()
export class PrismaMedicationCatalog implements MedicationCatalog {
  constructor(private readonly prisma: PrismaService) {}

  async exists(medicationId: string): Promise<boolean> {
    return (await this.prisma.db().medication.count({ where: { id: medicationId, isActive: true } })) > 0;
  }
}
