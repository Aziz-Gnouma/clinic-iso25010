import { Injectable } from '@nestjs/common';
import { Appointment as AppointmentRow } from '@prisma/client';
import { Appointment, AppointmentStatus } from '../../../domain/scheduling/appointment';
import { AppointmentRepository } from '../../../domain/scheduling/appointment.repository';
import { TimeSlot } from '../../../domain/scheduling/time-slot';
import { translatePersistenceError } from '../persistence-errors';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaAppointmentRepository implements AppointmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Appointment | null> {
    const row = await this.prisma.db().appointment.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findByDoctorBetween(doctorId: string, from: Date, to: Date): Promise<Appointment[]> {
    const rows = await this.prisma.db().appointment.findMany({
      where: { doctorId, startAt: { lt: to }, endAt: { gt: from } },
    });
    return rows.map(toDomain);
  }

  async findByPatientFrom(patientId: string, from: Date): Promise<Appointment[]> {
    const rows = await this.prisma.db().appointment.findMany({ where: { patientId, endAt: { gt: from } } });
    return rows.map(toDomain);
  }

  async save(appointment: Appointment): Promise<void> {
    const s = appointment.toSnapshot();
    try {
      await this.prisma.db().appointment.upsert({
        where: { id: s.id },
        create: {
          id: s.id,
          patientId: s.patientId,
          doctorId: s.doctorId,
          startAt: s.slot.start,
          endAt: s.slot.end,
          reason: s.reason,
          status: s.status,
          cancellationReason: s.cancellationReason,
        },
        update: { status: s.status, cancellationReason: s.cancellationReason },
      });
    } catch (error) {
      translatePersistenceError(error);
    }
  }
}

function toDomain(row: AppointmentRow): Appointment {
  return Appointment.restore({
    id: row.id,
    patientId: row.patientId,
    doctorId: row.doctorId,
    slot: TimeSlot.fromStored(row.startAt, row.endAt),
    reason: row.reason,
    status: row.status as AppointmentStatus,
    cancellationReason: row.cancellationReason,
  });
}
