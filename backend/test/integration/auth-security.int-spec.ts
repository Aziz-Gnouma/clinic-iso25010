import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PrismaService } from '../../src/infrastructure/persistence/prisma.service';
import { createTestApp, Fixtures, PASSWORD, resetDatabase, seedFixtures, tokenFor } from './support/test-app';

describe('Authentication & HTTP security (ISO 25010 §6.6)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;
  const http = () => request(app.getHttpServer());
  const login = (email: string, password: string) => http().post('/api/auth/login').send({ email, password });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await resetDatabase(prisma);
    fx = await seedFixtures(prisma);
  });
  afterAll(() => app.close());

  it('issues a JWT on valid credentials and resolves the actor', async () => {
    const res = await login(fx.emails.doctor1, PASSWORD).expect(200);
    expect(res.body).toMatchObject({ expiresIn: '15m', user: { role: 'DOCTOR', doctorId: fx.doctor1Id } });
    expect(res.body.user.passwordHash).toBeUndefined();

    const me = await http().get('/api/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(me.body).toMatchObject({ role: 'DOCTOR', doctorId: fx.doctor1Id });
  });

  it('returns the same 401 for unknown user and wrong password (no user enumeration)', async () => {
    const unknown = await login('ghost@test.tn', PASSWORD).expect(401);
    const wrong = await login(fx.emails.admin, 'Wrong#Pass2026').expect(401);
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('SEC-01 locks the account after 5 failures, persists the lock and audits every attempt', async () => {
    for (let i = 0; i < 5; i += 1) await login(fx.emails.doctor2, 'Wrong#Pass2026').expect(401);
    await login(fx.emails.doctor2, PASSWORD).expect(401);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: fx.emails.doctor2 } });
    expect(user.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    expect(await prisma.auditLog.count({ where: { actorId: user.id, action: 'LOGIN_FAILED' } })).toBe(6);

    await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: null } });
    await login(fx.emails.doctor2, PASSWORD).expect(200);
  });

  it.each([
    ['no token', undefined],
    ['malformed token', 'Bearer not-a-jwt'],
    ['wrong scheme', 'Basic abc'],
  ])('rejects a request with %s', async (_label, header) => {
    const req = http().get('/api/patients');
    if (header) req.set('Authorization', header);
    await req.expect(401);
  });

  it('rejects a token signed with another secret and an unsigned (alg=none) token', async () => {
    const claims = { sub: 'x', role: 'ADMIN', doctorId: null, patientId: null };
    const forged = new JwtService({ secret: 'attacker_secret_attacker_secret_xx' }).sign(claims, { issuer: 'mediclinic-api' });
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const unsigned = `${header}.${Buffer.from(JSON.stringify({ ...claims, iss: 'mediclinic-api' })).toString('base64url')}.`;

    await http().get('/api/users').set('Authorization', `Bearer ${forged}`).expect(401);
    await http().get('/api/users').set('Authorization', `Bearer ${unsigned}`).expect(401);
  });

  it('rejects unknown properties (mass assignment) and oversized bodies', async () => {
    const token = await tokenFor(app, fx.emails.receptionist);
    const res = await http()
      .post('/api/patients')
      .set('Authorization', `Bearer ${token}`)
      .send({ nationalId: '99999999', firstName: 'A', lastName: 'B', email: 'a@b.tn', phone: '22333444', birthDate: '1990-01-01', userId: 'x' })
      .expect(400);
    expect(JSON.stringify(res.body.message)).toContain('userId should not exist');

    await http().post('/api/auth/login').set('Content-Type', 'application/json').send(JSON.stringify({ email: 'x'.repeat(200_000) })).expect(413);
  });

  it('sends security headers and hides the framework', async () => {
    const res = await http().get('/api/health').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['strict-transport-security']).toBeDefined();
  });

  it('never leaks stack traces on malformed input', async () => {
    const res = await http().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email": ').expect(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.(js|ts):\d+/);
  });
});
