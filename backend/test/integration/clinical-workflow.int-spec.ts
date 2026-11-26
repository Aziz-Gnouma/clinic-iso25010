import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/infrastructure/persistence/prisma.service';
import { createTestApp, Fixtures, futureSlot, resetDatabase, seedFixtures, tokenFor } from './support/test-app';

/** End-to-end business flows over HTTP + PostgreSQL (ISO 25010 §6.1 functional suitability). */
describe('Clinical workflow (API ↔ database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;
  const t = {} as Record<'admin' | 'reception' | 'doc1' | 'doc2' | 'patient', string>;

  const as = (token: string) => ({
    get: (url: string) => request(app.getHttpServer()).get(url).set('Authorization', `Bearer ${token}`),
    post: (url: string, body: object = {}) => request(app.getHttpServer()).post(url).set('Authorization', `Bearer ${token}`).send(body),
  });
  const book = (token: string, patientId: string, start: string, doctorId = fx.doctor1Id) =>
    as(token).post('/api/appointments', { patientId, doctorId, start, durationMinutes: 30, reason: 'Check-up' });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
    t.admin = await tokenFor(app, fx.emails.admin);
    t.reception = await tokenFor(app, fx.emails.receptionist);
    t.doc1 = await tokenFor(app, fx.emails.doctor1);
    t.doc2 = await tokenFor(app, fx.emails.doctor2);
    t.patient = await tokenFor(app, fx.emails.patient);
  });
  afterAll(() => app.close());

  it('runs booking → confirm → check-in → note → complete → prescription → sign → dispense, fully audited', async () => {
    const patientId = fx.patientIds[0] as string;
    const apt = (await book(t.patient, patientId, futureSlot(3)).expect(201)).body;
    expect(apt.status).toBe('REQUESTED');

    await as(t.reception).post(`/api/appointments/${apt.id}/actions`, { action: 'confirm' }).expect(201);
    await as(t.reception).post(`/api/appointments/${apt.id}/actions`, { action: 'check-in' }).expect(201);
    await as(t.doc1).post(`/api/appointments/${apt.id}/notes`, { content: 'BP 12/8, no fever' }).expect(201);
    await as(t.doc1).post(`/api/appointments/${apt.id}/actions`, { action: 'complete' }).expect(201);

    const rx = (await as(t.doc1).post('/api/prescriptions', { appointmentId: apt.id }).expect(201)).body;
    await as(t.doc1).post(`/api/prescriptions/${rx.id}/items`, { medicationId: fx.medicationIds[0], dosage: '1 tab x3', quantity: 2, durationDays: 5 }).expect(201);
    await as(t.doc1).post(`/api/prescriptions/${rx.id}/sign`).expect(201);
    await as(t.reception).post(`/api/prescriptions/${rx.id}/dispense`).expect(201);

    const record = (await as(t.patient).get(`/api/patients/${patientId}/medical-record`).expect(200)).body;
    expect(record.appointments[0].notes[0].content).toBe('BP 12/8, no fever');
    expect(record.prescriptions[0]).toMatchObject({ status: 'DISPENSED', items: [{ medicationName: 'Paracetamol', quantity: 2 }] });

    const actions = (await prisma.auditLog.findMany({ orderBy: { at: 'asc' }, where: { action: { not: 'LOGIN_SUCCEEDED' } } })).map((a) => a.action);
    expect(actions).toEqual([
      'APPOINTMENT_BOOKED', 'APPOINTMENT_CONFIRMED', 'APPOINTMENT_CHECKED_IN', 'CONSULTATION_NOTE_ADDED', 'APPOINTMENT_COMPLETED',
      'PRESCRIPTION_DRAFTED', 'PRESCRIPTION_SIGNED', 'PRESCRIPTION_DISPENSED', 'MEDICAL_RECORD_VIEWED',
    ]);
  });

  it('BR-01 under concurrency: 10 simultaneous bookings of one slot → exactly one succeeds (DB exclusion constraint)', async () => {
    const start = futureSlot(4, '10:00');
    const results = await Promise.all(fx.patientIds.slice(1, 11).map((p) => book(t.reception, p, start)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error === 'BR-01')).toBe(true);
    expect(await prisma.appointment.count({ where: { startAt: new Date(start), doctorId: fx.doctor1Id } })).toBe(1);
  });

  it.each([
    ['BR-03 outside opening hours', () => futureSlot(5, '18:00'), 422, 'BR-03'],
    ['BR-03 misaligned start', () => futureSlot(5, '09:10'), 422, 'BR-03'],
  ])('rejects %s', async (_label, start, status, code) => {
    const res = await book(t.reception, fx.patientIds[11] as string, start()).expect(status);
    expect(res.body.error).toBe(code);
  });

  it('BR-04 refuses a late cancellation by the patient but accepts it from reception', async () => {
    const start = new Date(Date.now() + 2 * 3_600_000);
    start.setUTCMinutes(0, 0, 0);
    const apt = await prisma.appointment.create({
      data: { id: crypto.randomUUID(), patientId: fx.patientIds[0] as string, doctorId: fx.doctor2Id, startAt: start, endAt: new Date(start.getTime() + 1_800_000), reason: 'x', status: 'CONFIRMED' },
    });
    const late = await as(t.patient).post(`/api/appointments/${apt.id}/cancel`, { reason: 'Busy' }).expect(422);
    expect(late.body.error).toBe('BR-04');
    await as(t.reception).post(`/api/appointments/${apt.id}/cancel`, { reason: 'Busy' }).expect(201);
  });

  it('BR-07 rejects a duplicate national ID with 409', async () => {
    const body = { nationalId: '20000001', firstName: 'Dup', lastName: 'Licate', email: 'new@test.tn', phone: '22333444', birthDate: '1990-01-01' };
    const res = await as(t.reception).post('/api/patients', body).expect(409);
    expect(res.body.error).toBe('BR-07');
  });

  it('BR-05/BR-06/STATE_TRANSITION are reported with their rule code', async () => {
    const apt = (await book(t.reception, fx.patientIds[11] as string, futureSlot(6))).body;
    expect((await as(t.doc1).post('/api/prescriptions', { appointmentId: apt.id }).expect(422)).body.error).toBe('BR-05');
    expect((await as(t.doc1).post(`/api/appointments/${apt.id}/actions`, { action: 'complete' }).expect(409)).body.error).toBe('STATE_TRANSITION');
  });

  it('searches patients by name fragment, escapes LIKE wildcards and paginates', async () => {
    const res = await as(t.reception).get('/api/patients?q=portal').expect(200);
    expect(res.body).toMatchObject({ total: 1, items: [{ lastName: 'Portal' }] });
    expect((await as(t.reception).get('/api/patients?q=%25%25').expect(200)).body.total).toBe(0);
    expect((await as(t.reception).get('/api/patients?pageSize=5&page=2').expect(200)).body).toMatchObject({ page: 2, pageSize: 5, total: 12 });
    await as(t.reception).get('/api/patients?pageSize=1000').expect(400);
  });

  it('computes dashboard aggregates consistent with the data', async () => {
    const res = await as(t.admin).get('/api/dashboard').expect(200);
    const total = await prisma.appointment.count({ where: { startAt: { gte: new Date(res.body.period.from), lt: new Date(res.body.period.to) } } });
    expect(res.body.appointments.total).toBe(total);
    expect(res.body.totals.patients).toBe(12);
    expect(res.body.topMedications[0]).toEqual({ name: 'Paracetamol', prescribed: 1 });
  });
});
