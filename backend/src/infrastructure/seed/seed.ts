/* Demo data seeding. Idempotent: does nothing if the admin account already exists. */
import { AppointmentStatus, PrescriptionStatus, Prisma, PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { BCRYPT_COST } from '../security/security.adapters';
import { DEMO_ACCOUNTS, FIRST_NAMES, LAST_NAMES, MEDICATIONS, SPECIALTIES } from './seed-data';

const PATIENT_COUNT = 2000;
const SLOTS_UTC = ['08:00', '08:45', '09:30', '10:15', '11:00', '11:45']; // 09:00-13:15 Tunis
const DAY_MS = 86_400_000;

/** Deterministic PRNG (mulberry32) so every machine gets the same demo data. */
function prng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = prng(25010);
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;

async function seedReferenceData(db: PrismaClient) {
  const specialties = SPECIALTIES.map((name) => ({ id: randomUUID(), name }));
  await db.specialty.createMany({ data: specialties });
  const medications = MEDICATIONS.map(([name, form, strength]) => ({ id: randomUUID(), name, form, strength }));
  await db.medication.createMany({ data: medications });
  return { specialtyIds: specialties.map((s) => s.id), medicationIds: medications.map((m) => m.id) };
}

async function seedUsers(db: PrismaClient, specialtyIds: string[]) {
  const doctorIds: string[] = [];
  for (const [index, account] of DEMO_ACCOUNTS.entries()) {
    if (account.role === Role.PATIENT) continue;
    const userId = randomUUID();
    const passwordHash = await bcrypt.hash(account.password, BCRYPT_COST);
    await db.user.create({ data: { id: userId, email: account.email, fullName: account.fullName, role: account.role, passwordHash } });
    if (account.role !== Role.DOCTOR) continue;
    const doctorId = randomUUID();
    doctorIds.push(doctorId);
    await db.doctor.create({
      data: {
        id: doctorId,
        userId,
        licenseNumber: `TN-MED-${1000 + index}`,
        specialties: { create: [{ specialtyId: specialtyIds[index % specialtyIds.length] as string }] },
      },
    });
  }
  return doctorIds;
}

async function seedPatients(db: PrismaClient): Promise<string[]> {
  const patients: Prisma.PatientCreateManyInput[] = Array.from({ length: PATIENT_COUNT }, (_, i) => {
    const firstName = pick(FIRST_NAMES);
    const lastName = pick(LAST_NAMES);
    return {
      id: randomUUID(),
      nationalId: String(10_000_000 + i),
      firstName,
      lastName,
      email: `${firstName}.${lastName}.${i}@mail.tn`.toLowerCase().replace(/\s+/g, '-'),
      phone: `+216${20_000_000 + Math.floor(rand() * 79_999_999)}`,
      birthDate: new Date(Date.UTC(1940 + Math.floor(rand() * 80), Math.floor(rand() * 12), 1 + Math.floor(rand() * 28))),
    };
  });
  await db.patient.createMany({ data: patients });
  return patients.map((p) => p.id as string);
}

/** Linked portal account for the first patient (demo of the PATIENT role). */
async function seedPatientAccount(db: PrismaClient, patientId: string) {
  const account = DEMO_ACCOUNTS.find((a) => a.role === Role.PATIENT)!;
  const userId = randomUUID();
  await db.user.create({
    data: {
      id: userId,
      email: account.email,
      fullName: account.fullName,
      role: Role.PATIENT,
      passwordHash: await bcrypt.hash(account.password, BCRYPT_COST),
    },
  });
  await db.patient.update({ where: { id: patientId }, data: { userId, email: account.email, firstName: 'Amira', lastName: 'Ben Salah' } });
}

function workingDays(fromOffset: number, toOffset: number): Date[] {
  const today = new Date();
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const days: Date[] = [];
  for (let offset = fromOffset; offset <= toOffset; offset += 1) {
    const day = new Date(base + offset * DAY_MS);
    if (day.getUTCDay() !== 0) days.push(day);
  }
  return days;
}

const atTime = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day.getTime() + ((h as number) * 60 + (m as number)) * 60_000);
};

function pastStatus(): AppointmentStatus {
  const r = rand();
  if (r < 0.75) return AppointmentStatus.COMPLETED;
  return r < 0.88 ? AppointmentStatus.CANCELLED : AppointmentStatus.NO_SHOW;
}

const REASONS = ['Consultation de suivi', 'Fièvre', 'Douleurs thoraciques', 'Contrôle tension', 'Bilan annuel', 'Toux persistante'];

/**
 * One appointment per (day, doctor, slot), 80 % occupancy. Patients are taken sequentially
 * (never twice in the future window), so BR-01/02/08 hold for the seeded data too.
 */
function buildAppointments(doctorIds: string[], patientIds: string[]): Prisma.AppointmentCreateManyInput[] {
  const now = Date.now();
  const candidates = workingDays(-60, 14)
    .flatMap((day) => doctorIds.flatMap((doctorId) => SLOTS_UTC.map((slot) => ({ doctorId, startAt: atTime(day, slot) }))))
    .filter(({ startAt }) => rand() >= 0.2 && Math.abs(startAt.getTime() - now) >= DAY_MS); // keep "today" free for live demos

  return candidates.map(({ doctorId, startAt }, i) => {
    const status = startAt.getTime() > now ? pick([AppointmentStatus.REQUESTED, AppointmentStatus.CONFIRMED]) : pastStatus();
    return {
      id: randomUUID(),
      doctorId,
      patientId: patientIds[1 + (i % (patientIds.length - 1))] as string, // patient 0 = demo portal patient
      startAt,
      endAt: new Date(startAt.getTime() + 30 * 60_000),
      reason: pick(REASONS),
      status,
      cancellationReason: status === AppointmentStatus.CANCELLED ? 'Indisponibilité du patient' : null,
    };
  });
}

async function seedPrescriptions(db: PrismaClient, appointments: Prisma.AppointmentCreateManyInput[], medicationIds: string[]) {
  const completed = appointments.filter((a) => a.status === AppointmentStatus.COMPLETED && rand() < 0.6);
  const prescriptions: Prisma.PrescriptionCreateManyInput[] = [];
  const items: Prisma.PrescriptionItemCreateManyInput[] = [];
  for (const a of completed) {
    const id = randomUUID();
    const signedAt = new Date(new Date(a.endAt).getTime() + 5 * 60_000);
    prescriptions.push({ id, appointmentId: a.id as string, patientId: a.patientId, doctorId: a.doctorId, status: rand() < 0.7 ? PrescriptionStatus.DISPENSED : PrescriptionStatus.SIGNED, signedAt, createdAt: signedAt });
    const meds = new Set(Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(medicationIds)));
    meds.forEach((medicationId) => items.push({ prescriptionId: id, medicationId, dosage: pick(['1 cp matin et soir', '1 cp 3x/jour', '2 cp le soir']), quantity: 1 + Math.floor(rand() * 3), durationDays: pick([5, 7, 10, 30]) }));
  }
  await db.prescription.createMany({ data: prescriptions });
  await db.prescriptionItem.createMany({ data: items });
  return prescriptions.length;
}

async function seedDemoPatientHistory(db: PrismaClient, patientId: string, doctorId: string, medicationIds: string[]) {
  const [lastWeek] = workingDays(-8, -7);
  const [nextWeek] = workingDays(7, 8);
  const pastId = randomUUID();
  const pastStart = atTime(lastWeek as Date, '13:00');
  const end = (d: Date) => new Date(d.getTime() + 30 * 60_000);
  await db.appointment.create({ data: { id: pastId, patientId, doctorId, startAt: pastStart, endAt: end(pastStart), reason: 'Angine', status: AppointmentStatus.COMPLETED } });
  await db.consultationNote.create({ data: { id: randomUUID(), appointmentId: pastId, doctorId, content: 'Angine érythémateuse, pas de fièvre. Traitement symptomatique.', createdAt: end(pastStart) } });
  await db.prescription.create({
    data: {
      id: randomUUID(), appointmentId: pastId, patientId, doctorId, status: PrescriptionStatus.SIGNED, signedAt: end(pastStart),
      items: { create: [{ medicationId: medicationIds[0] as string, dosage: '1 cp 3x/jour', quantity: 2, durationDays: 5 }] },
    },
  });
  const nextStart = atTime(nextWeek as Date, '13:00');
  await db.appointment.create({ data: { id: randomUUID(), patientId, doctorId, startAt: nextStart, endAt: end(nextStart), reason: 'Contrôle', status: AppointmentStatus.CONFIRMED } });
}

export async function seed(db: PrismaClient): Promise<void> {
  if (await db.user.findUnique({ where: { email: DEMO_ACCOUNTS[0]!.email } })) {
    console.log('Seed: demo data already present, skipping.');
    return;
  }
  const { specialtyIds, medicationIds } = await seedReferenceData(db);
  const doctorIds = await seedUsers(db, specialtyIds);
  const patientIds = await seedPatients(db);
  await seedPatientAccount(db, patientIds[0] as string);
  const appointments = buildAppointments(doctorIds, patientIds);
  await db.appointment.createMany({ data: appointments });
  const prescriptionCount = await seedPrescriptions(db, appointments, medicationIds);
  await seedDemoPatientHistory(db, patientIds[0] as string, doctorIds[0] as string, medicationIds);
  console.log(`Seed: ${patientIds.length} patients, ${appointments.length + 2} appointments, ${prescriptionCount + 1} prescriptions.`);
}

if (require.main === module) {
  const db = new PrismaClient();
  seed(db)
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
