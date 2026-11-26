import { RegisterPatientCommand, RegisterPatientUseCase } from '../../../src/application/patients/register-patient.use-case';
import { actors, makeContext, TestContext } from '../../support/in-memory';

const command = (overrides: Partial<RegisterPatientCommand> = {}): RegisterPatientCommand => ({
  nationalId: '87654321',
  firstName: 'Youssef',
  lastName: 'Trabelsi',
  email: 'youssef@mail.tn',
  phone: '55111222',
  birthDate: new Date('1985-03-02T00:00:00Z'),
  ...overrides,
});

describe('RegisterPatientUseCase', () => {
  let ctx: TestContext;
  let useCase: RegisterPatientUseCase;

  beforeEach(() => {
    ctx = makeContext();
    useCase = new RegisterPatientUseCase(ctx);
  });

  it('registers a patient and writes an audit entry', async () => {
    const patient = await useCase.execute(actors.receptionist, command());

    expect(await ctx.patients.findById(patient.id)).not.toBeNull();
    expect(ctx.audit.entries).toEqual([
      expect.objectContaining({ actorId: 'u-recep', action: 'PATIENT_REGISTERED', entityId: patient.id }),
    ]);
  });

  it('BR-07 rejects a duplicate national ID', async () => {
    await expect(useCase.execute(actors.admin, command({ nationalId: '11111111' }))).rejects.toMatchObject({
      code: 'BR-07',
    });
  });

  it('BR-07 rejects a duplicate email, case-insensitively', async () => {
    await expect(useCase.execute(actors.admin, command({ email: 'PAT-1@mail.tn' }))).rejects.toMatchObject({
      code: 'BR-07',
    });
  });

  it.each([
    ['doctor', actors.doctor1],
    ['patient', actors.patient1],
  ])('forbids a %s from registering patients', async (_label, actor) => {
    await expect(useCase.execute(actor, command())).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ctx.patients.count).toBe(2);
  });

  it('rolls back the patient if the audit write fails', async () => {
    ctx.audit.failNext = true;
    await expect(useCase.execute(actors.receptionist, command())).rejects.toThrow('Audit store unavailable');
    expect(ctx.patients.count).toBe(2);
  });
});
