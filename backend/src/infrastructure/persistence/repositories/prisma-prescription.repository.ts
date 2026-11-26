import { Injectable } from '@nestjs/common';
import { Prescription, PrescriptionStatus } from '../../../domain/prescription/prescription';
import { PrescriptionRepository } from '../../../domain/prescription/prescription.repository';
import { translatePersistenceError } from '../persistence-errors';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaPrescriptionRepository implements PrescriptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Prescription | null> {
    const row = await this.prisma.db().prescription.findUnique({ where: { id }, include: { items: true } });
    if (!row) return null;
    return Prescription.restore({
      id: row.id,
      appointmentId: row.appointmentId,
      patientId: row.patientId,
      doctorId: row.doctorId,
      status: row.status as PrescriptionStatus,
      signedAt: row.signedAt,
      items: row.items.map(({ medicationId, dosage, quantity, durationDays }) => ({
        medicationId,
        dosage,
        quantity,
        durationDays,
      })),
    });
  }

  /** Aggregate save: header + full replacement of its lines, atomically (callers run inside a UnitOfWork). */
  async save(prescription: Prescription): Promise<void> {
    const { items, ...header } = prescription.toSnapshot();
    const db = this.prisma.db();
    try {
      await db.prescription.upsert({
        where: { id: header.id },
        create: header,
        update: { status: header.status, signedAt: header.signedAt },
      });
      await db.prescriptionItem.deleteMany({ where: { prescriptionId: header.id } });
      await db.prescriptionItem.createMany({ data: items.map((i) => ({ ...i, prescriptionId: header.id })) });
    } catch (error) {
      translatePersistenceError(error);
    }
  }
}
