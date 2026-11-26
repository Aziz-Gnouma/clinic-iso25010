import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, Fixtures, resetDatabase, seedFixtures, tokenFor } from './support/test-app';

type RoleName = 'admin' | 'receptionist' | 'doctor1' | 'doctor2' | 'patient';

/**
 * Access-control matrix (OWASP A01 Broken Access Control), executed over HTTP.
 * Each row: who calls what, and the status the API must answer.
 */
describe('Role-based access control matrix', () => {
  let app: INestApplication;
  let fx: Fixtures;
  const tokens = {} as Record<RoleName, string>;

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    await resetDatabase(created.prisma);
    fx = await seedFixtures(created.prisma);
    for (const role of Object.keys(fx.emails) as RoleName[]) tokens[role] = await tokenFor(app, fx.emails[role]);
  });
  afterAll(() => app.close());

  const own = () => fx.patientIds[0] as string;
  const other = () => fx.patientIds[1] as string;

  const cases: Array<[RoleName, 'get' | 'post' | 'delete', () => string, number]> = [
    ['admin', 'get', () => '/api/users', 200],
    ['receptionist', 'get', () => '/api/users', 403],
    ['doctor1', 'get', () => '/api/users', 403],
    ['patient', 'get', () => '/api/users', 403],
    ['admin', 'get', () => '/api/audit-logs', 200],
    ['receptionist', 'get', () => '/api/audit-logs', 403],
    ['receptionist', 'get', () => '/api/patients', 200],
    ['doctor1', 'get', () => '/api/patients', 200],
    ['patient', 'get', () => '/api/patients', 403],
    ['patient', 'get', () => `/api/patients/${own()}`, 200],
    ['patient', 'get', () => `/api/patients/${other()}`, 403],
    ['receptionist', 'get', () => `/api/patients/${own()}/medical-record`, 403],
    ['admin', 'get', () => `/api/patients/${own()}/medical-record`, 403],
    ['doctor2', 'get', () => `/api/patients/${own()}/medical-record`, 403],
    ['patient', 'get', () => `/api/patients/${own()}/medical-record`, 200],
    ['patient', 'get', () => `/api/patients/${other()}/medical-record`, 403],
    ['doctor1', 'post', () => '/api/medications', 403],
    ['receptionist', 'post', () => '/api/medications', 403],
    ['patient', 'get', () => '/api/medications', 403],
    ['patient', 'get', () => '/api/dashboard', 403],
    ['doctor1', 'get', () => '/api/dashboard', 200],
    ['receptionist', 'delete', () => `/api/patients/${other()}`, 403],
    ['doctor1', 'delete', () => `/api/patients/${other()}`, 403],
  ];

  it.each(cases)('%s %s → expected status', async (role, method, path, expected) => {
    const res = await request(app.getHttpServer())[method](path()).set('Authorization', `Bearer ${tokens[role]}`).send({ name: 'X', form: 'Y', strength: 'Z' });
    expect(res.status).toBe(expected);
  });

  it('scopes lists: a patient only sees their own appointments, a doctor only their agenda', async () => {
    const asPatient = await request(app.getHttpServer())
      .get(`/api/appointments?patientId=${other()}`)
      .set('Authorization', `Bearer ${tokens.patient}`)
      .expect(200);
    expect(asPatient.body.items.every((a: { patient: { id: string } }) => a.patient.id === own())).toBe(true);

    const asDoctor = await request(app.getHttpServer())
      .get(`/api/appointments?doctorId=${fx.doctor2Id}`)
      .set('Authorization', `Bearer ${tokens.doctor1}`)
      .expect(200);
    expect(asDoctor.body.items.every((a: { doctor: { id: string } }) => a.doctor.id === fx.doctor1Id)).toBe(true);
  });
});
