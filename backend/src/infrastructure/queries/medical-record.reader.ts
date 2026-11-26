import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MedicalRecordReader, MedicalRecordView } from '../../application/records/medical-record';
import { AppointmentStatus } from '../../domain/scheduling/appointment';
import { PrescriptionStatus } from '../../domain/prescription/prescription';
import { PrismaService } from '../persistence/prisma.service';

const doctorName = { select: { user: { select: { fullName: true } } } } as const;

const RECORD_INCLUDE = {
  appointments: {
    orderBy: { startAt: 'desc' },
    include: { doctor: doctorName, notes: { orderBy: { createdAt: 'asc' } } },
  },
  prescriptions: {
    orderBy: { createdAt: 'desc' },
    include: { doctor: doctorName, items: { include: { medication: { select: { name: true } } } } },
  },
} satisfies Prisma.PatientInclude;

type RecordRow = Prisma.PatientGetPayload<{ include: typeof RECORD_INCLUDE }>;

@Injectable()
export class PrismaMedicalRecordReader implements MedicalRecordReader {
  constructor(private readonly prisma: PrismaService) {}

  async hasCareRelationship(doctorId: string, patientId: string): Promise<boolean> {
    return (await this.prisma.appointment.count({ where: { doctorId, patientId } })) > 0;
  }

  async read(patientId: string): Promise<MedicalRecordView | null> {
    const row = await this.prisma.patient.findUnique({ where: { id: patientId }, include: RECORD_INCLUDE });
    return row ? toView(row) : null;
  }
}

function toView(p: RecordRow): MedicalRecordView {
  return {
    patient: {
      id: p.id,
      nationalId: p.nationalId,
      firstName: p.firstName,
      lastName: p.lastName,
      birthDate: p.birthDate.toISOString().slice(0, 10),
      email: p.email,
      phone: p.phone,
    },
    appointments: p.appointments.map(toAppointment),
    prescriptions: p.prescriptions.map(toPrescription),
  };
}

function toAppointment(a: RecordRow['appointments'][number]): MedicalRecordView['appointments'][number] {
  return {
    id: a.id,
    start: a.startAt.toISOString(),
    end: a.endAt.toISOString(),
    status: a.status as AppointmentStatus,
    reason: a.reason,
    doctorName: a.doctor.user.fullName,
    notes: a.notes.map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt.toISOString() })),
  };
}

function toPrescription(rx: RecordRow['prescriptions'][number]): MedicalRecordView['prescriptions'][number] {
  return {
    id: rx.id,
    appointmentId: rx.appointmentId,
    status: rx.status as PrescriptionStatus,
    signedAt: rx.signedAt?.toISOString() ?? null,
    doctorName: rx.doctor.user.fullName,
    items: rx.items.map((i) => ({
      medicationId: i.medicationId,
      medicationName: i.medication.name,
      dosage: i.dosage,
      quantity: i.quantity,
      durationDays: i.durationDays,
    })),
  };
}
