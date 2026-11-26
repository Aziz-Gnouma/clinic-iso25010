import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/bootstrap';
import { PrismaService } from '../../../src/infrastructure/persistence/prisma.service';

export const PASSWORD = 'Test#Pass2026';

export interface Fixtures {
  doctor1Id: string;
  doctor2Id: string;
  patientIds: string[]; // patientIds[0] has a portal account (patient@test.tn)
  medicationIds: string[];
  emails: Record<'admin' | 'receptionist' | 'doctor1' | 'doctor2' | 'patient', string>;
}

/** Builds the real AppModule with the production HTTP configuration (helmet, validation, guards...). */
export async function createTestApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** TRUNCATE does not fire the row-level append-only trigger, so tests can start from a clean slate. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "AuditLog","PrescriptionItem","Prescription","ConsultationNote","Appointment","DoctorSpecialty","Doctor","Patient","Medication","Specialty","User" CASCADE',
  );
}

async function createUser(prisma: PrismaService, email: string, role: Role, hash: string): Promise<string> {
  const id = randomUUID();
  await prisma.user.create({ data: { id, email, fullName: email.split('@')[0] as string, role, passwordHash: hash } });
  return id;
}

export async function seedFixtures(prisma: PrismaService): Promise<Fixtures> {
  const hash = await bcrypt.hash(PASSWORD, 4); // low cost: test speed only
  const emails = {
    admin: 'admin@test.tn',
    receptionist: 'reception@test.tn',
    doctor1: 'doc1@test.tn',
    doctor2: 'doc2@test.tn',
    patient: 'patient@test.tn',
  };
  await createUser(prisma, emails.admin, Role.ADMIN, hash);
  await createUser(prisma, emails.receptionist, Role.RECEPTIONIST, hash);
  const [doctor1Id, doctor2Id] = [randomUUID(), randomUUID()];
  await prisma.doctor.create({ data: { id: doctor1Id, userId: await createUser(prisma, emails.doctor1, Role.DOCTOR, hash), licenseNumber: 'TN-1' } });
  await prisma.doctor.create({ data: { id: doctor2Id, userId: await createUser(prisma, emails.doctor2, Role.DOCTOR, hash), licenseNumber: 'TN-2' } });

  const patientIds = Array.from({ length: 12 }, () => randomUUID());
  await prisma.patient.createMany({
    data: patientIds.map((id, i) => ({
      id,
      nationalId: String(20_000_000 + i),
      firstName: `First${i}`,
      lastName: i === 0 ? 'Portal' : `Last${i}`,
      email: `p${i}@test.tn`,
      phone: '22333444',
      birthDate: new Date('1990-01-01'),
    })),
  });
  const patientUser = await createUser(prisma, emails.patient, Role.PATIENT, hash);
  await prisma.patient.update({ where: { id: patientIds[0] }, data: { userId: patientUser } });

  const medicationIds = [randomUUID(), randomUUID()];
  await prisma.medication.createMany({
    data: [
      { id: medicationIds[0] as string, name: 'Paracetamol', form: 'Tablet', strength: '500 mg' },
      { id: medicationIds[1] as string, name: 'Amoxicillin', form: 'Capsule', strength: '500 mg' },
    ],
  });
  return { doctor1Id, doctor2Id, patientIds, medicationIds, emails };
}

export async function tokenFor(app: INestApplication, email: string, password = PASSWORD): Promise<string> {
  const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password }).expect(200);
  return res.body.accessToken as string;
}

/**
 * A slot `daysAhead` working days from now, at `hhmmUtc` (default 09:00 UTC = 10:00 Tunis),
 * always inside opening hours and never on a Sunday.
 */
export function futureSlot(daysAhead: number, hhmmUtc = '09:00'): string {
  const [h, m] = hhmmUtc.split(':').map(Number);
  const day = new Date();
  day.setUTCHours(h as number, m as number, 0, 0);
  let remaining = daysAhead;
  while (remaining > 0 || day.getUTCDay() === 0) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() !== 0) remaining -= 1;
  }
  return day.toISOString();
}
