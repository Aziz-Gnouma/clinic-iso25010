import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AUDIT_LOG, AuditLog } from '../../application/ports/audit-log';
import { NotFoundError } from '../../application/shared/application-error';
import { Actor } from '../../application/shared/actor';
import { translatePersistenceError } from '../persistence/persistence-errors';
import { PrismaService } from '../persistence/prisma.service';

export interface MedicationInput {
  name: string;
  form: string;
  strength: string;
  isActive?: boolean;
}

const DOCTOR_SELECT = {
  id: true,
  licenseNumber: true,
  user: { select: { id: true, fullName: true, email: true, isActive: true } },
  specialties: { select: { specialty: { select: { id: true, name: true } } } },
} satisfies Prisma.DoctorSelect;

/** Reference data: doctors, specialties, medications, patient removal. Simple CRUD, no domain rules. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_LOG) private readonly audit: AuditLog,
  ) {}

  // ---- Doctors & specialties (N-N) ----
  listDoctors(filters: { specialtyId?: string; includeInactive?: boolean }) {
    return this.prisma.doctor.findMany({
      where: {
        user: filters.includeInactive ? undefined : { isActive: true },
        specialties: filters.specialtyId ? { some: { specialtyId: filters.specialtyId } } : undefined,
      },
      select: DOCTOR_SELECT,
      orderBy: { user: { fullName: 'asc' } },
    });
  }

  async updateDoctor(id: string, input: { licenseNumber?: string; specialtyIds?: string[] }) {
    return this.guard(() =>
      this.prisma.doctor.update({
        where: { id },
        data: {
          licenseNumber: input.licenseNumber?.trim(),
          specialties: input.specialtyIds
            ? { deleteMany: {}, create: input.specialtyIds.map((specialtyId) => ({ specialtyId })) }
            : undefined,
        },
        select: DOCTOR_SELECT,
      }),
    );
  }

  listSpecialties() {
    return this.prisma.specialty.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { doctors: true } } } });
  }

  createSpecialty(name: string) {
    return this.guard(() => this.prisma.specialty.create({ data: { id: randomUUID(), name: name.trim() } }));
  }

  // ---- Medications (full CRUD) ----
  listMedications(filters: { q?: string; includeInactive?: boolean }) {
    return this.prisma.medication.findMany({
      where: {
        isActive: filters.includeInactive ? undefined : true,
        name: filters.q ? { contains: filters.q, mode: 'insensitive' } : undefined,
      },
      orderBy: { name: 'asc' },
      take: 200,
    });
  }

  async getMedication(id: string) {
    const medication = await this.prisma.medication.findUnique({ where: { id } });
    if (!medication) throw new NotFoundError('Medication', id);
    return medication;
  }

  createMedication(actor: Actor, input: MedicationInput) {
    const id = randomUUID();
    return this.audited(actor, id, 'created', () =>
      this.prisma.db().medication.create({
        data: { id, name: input.name.trim(), form: input.form.trim(), strength: input.strength.trim(), isActive: input.isActive ?? true },
      }),
    );
  }

  updateMedication(actor: Actor, id: string, input: Partial<MedicationInput>) {
    return this.audited(actor, id, 'updated', () =>
      this.prisma.db().medication.update({ where: { id }, data: trimMedication(input) }),
    );
  }

  removeMedication(actor: Actor, id: string) {
    return this.audited(actor, id, 'deleted', () => this.prisma.db().medication.delete({ where: { id } }));
  }

  // ---- Patients: deletion only (creation/update go through use cases) ----
  async removePatient(actor: Actor, id: string): Promise<void> {
    await this.guard(() =>
      this.prisma.inTransaction(async () => {
        await this.prisma.db().patient.delete({ where: { id } });
        await this.audit.record({ actorId: actor.userId, action: 'PATIENT_DELETED', entityType: 'Patient', entityId: id, at: new Date() });
      }),
    );
  }

  private audited<T>(actor: Actor, id: string, change: string, write: () => Promise<T>): Promise<T> {
    return this.guard(() =>
      this.prisma.inTransaction(async () => {
        const result = await write();
        await this.audit.record({ actorId: actor.userId, action: 'MEDICATION_CHANGED', entityType: 'Medication', entityId: id, at: new Date(), details: { change } });
        return result;
      }),
    );
  }

  /** Maps "record not found" to 404 and constraint errors to documented domain errors. */
  private async guard<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundError('Record', 'requested');
      }
      return translatePersistenceError(error);
    }
  }
}

function trimMedication(input: Partial<MedicationInput>): Partial<MedicationInput> {
  return {
    name: input.name?.trim(),
    form: input.form?.trim(),
    strength: input.strength?.trim(),
    isActive: input.isActive,
  };
}
