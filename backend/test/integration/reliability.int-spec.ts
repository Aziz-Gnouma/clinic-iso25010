import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { UNIT_OF_WORK, UnitOfWork } from '../../src/application/ports/unit-of-work';
import { APPOINTMENT_REPOSITORY, AppointmentRepository } from '../../src/domain/scheduling/appointment.repository';
import { Appointment } from '../../src/domain/scheduling/appointment';
import { TimeSlot } from '../../src/domain/scheduling/time-slot';
import { PrismaService } from '../../src/infrastructure/persistence/prisma.service';
import { createTestApp, Fixtures, futureSlot, resetDatabase, seedFixtures, tokenFor } from './support/test-app';

/** ISO 25010 §6.5 Reliability: atomicity, integrity under failure and concurrency, recoverability. */
describe('Reliability', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
  });
  afterAll(() => app.close());

  it('rolls back every write of a unit of work when it fails midway (no partial data)', async () => {
    const uow = app.get<UnitOfWork>(UNIT_OF_WORK);
    const repo = app.get<AppointmentRepository>(APPOINTMENT_REPOSITORY);
    const id = randomUUID();
    const appointment = Appointment.request({
      id, patientId: fx.patientIds[2] as string, doctorId: fx.doctor1Id, slot: TimeSlot.create(new Date(futureSlot(2)), 30), reason: 'x',
    });

    await expect(
      uow.run(async () => {
        await repo.save(appointment);
        throw new Error('simulated crash after the first write');
      }),
    ).rejects.toThrow('simulated crash');
    expect(await prisma.appointment.findUnique({ where: { id } })).toBeNull();
  });

  it('keeps the audit trail append-only at the database level', async () => {
    await tokenFor(app, fx.emails.admin); // produces a LOGIN_SUCCEEDED row
    const row = await prisma.auditLog.findFirstOrThrow();
    await expect(prisma.auditLog.update({ where: { id: row.id }, data: { action: 'TAMPERED' } })).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.delete({ where: { id: row.id } })).rejects.toThrow(/append-only/);
  });

  it('BR-07 under concurrency: 5 simultaneous registrations of the same CIN → one 201, four 409', async () => {
    const token = await tokenFor(app, fx.emails.receptionist);
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        request(app.getHttpServer())
          .post('/api/patients')
          .set('Authorization', `Bearer ${token}`)
          .send({ nationalId: '55555555', firstName: 'Race', lastName: `R${i}`, email: `race${i}@test.tn`, phone: '22333444', birthDate: '1990-01-01' }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await prisma.patient.count({ where: { nationalId: '55555555' } })).toBe(1);
  });

  it('refuses to delete a patient who has appointments (referential integrity) and keeps the data', async () => {
    const admin = await tokenFor(app, fx.emails.admin);
    const reception = await tokenFor(app, fx.emails.receptionist);
    const patientId = fx.patientIds[3] as string;
    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${reception}`)
      .send({ patientId, doctorId: fx.doctor2Id, start: futureSlot(3, '11:00'), durationMinutes: 30, reason: 'x' })
      .expect(201);

    const res = await request(app.getHttpServer()).delete(`/api/patients/${patientId}`).set('Authorization', `Bearer ${admin}`).expect(409);
    expect(res.body.error).toBe('IN_USE');
    expect(await prisma.patient.count({ where: { id: patientId } })).toBe(1);
  });

  it('stays healthy after a burst of invalid requests', async () => {
    const server = app.getHttpServer();
    await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        request(server).post('/api/auth/login').set('Content-Type', 'application/json').send(i % 2 ? '{bad json' : '{"email":1}'),
      ),
    );
    await request(server).get('/api/health').expect(200, { status: 'ok', database: 'up' });
  });
});
