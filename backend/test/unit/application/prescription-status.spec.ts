import { ChangePrescriptionStatusUseCase } from '../../../src/application/prescriptions/change-prescription-status.use-case';
import { RemovePrescriptionItemUseCase } from '../../../src/application/prescriptions/remove-prescription-item.use-case';
import { Prescription, PrescriptionStatus as P } from '../../../src/domain/prescription/prescription';
import { actors, makeContext, TestContext } from '../../support/in-memory';

const seedRx = (ctx: TestContext, status: P) =>
  ctx.prescriptions.save(
    Prescription.restore({
      id: 'rx',
      appointmentId: 'apt',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      status,
      signedAt: null,
      items: [{ medicationId: 'med-paracetamol', dosage: '1/day', quantity: 1, durationDays: 3 }],
    }),
  );

describe('ChangePrescriptionStatusUseCase', () => {
  let ctx: TestContext;
  let useCase: ChangePrescriptionStatusUseCase;

  beforeEach(() => {
    ctx = makeContext();
    useCase = new ChangePrescriptionStatusUseCase(ctx);
  });

  it('lets the front desk dispense a signed prescription', async () => {
    await seedRx(ctx, P.SIGNED);
    await expect(useCase.execute(actors.receptionist, { prescriptionId: 'rx', action: 'dispense' })).resolves.toMatchObject({ status: P.DISPENSED });
    expect(ctx.audit.actions()).toEqual(['PRESCRIPTION_DISPENSED']);
  });

  it('refuses to dispense a draft', async () => {
    await seedRx(ctx, P.DRAFT);
    await expect(useCase.execute(actors.admin, { prescriptionId: 'rx', action: 'dispense' })).rejects.toMatchObject({ code: 'STATE_TRANSITION' });
  });

  it('lets only the prescribing doctor cancel', async () => {
    await seedRx(ctx, P.SIGNED);
    await expect(useCase.execute(actors.doctor2, { prescriptionId: 'rx', action: 'cancel' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(useCase.execute(actors.receptionist, { prescriptionId: 'rx', action: 'cancel' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(useCase.execute(actors.doctor1, { prescriptionId: 'rx', action: 'cancel' })).resolves.toMatchObject({ status: P.CANCELLED });
  });

  it('forbids a doctor from dispensing and returns NOT_FOUND for unknown ids', async () => {
    await expect(useCase.execute(actors.doctor1, { prescriptionId: 'rx', action: 'dispense' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(useCase.execute(actors.admin, { prescriptionId: 'nope', action: 'dispense' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('RemovePrescriptionItemUseCase', () => {
  it('removes a line from a draft, refuses on a signed one (BR-06)', async () => {
    const ctx = makeContext();
    const useCase = new RemovePrescriptionItemUseCase(ctx);
    await seedRx(ctx, P.DRAFT);
    await expect(useCase.execute(actors.doctor1, { prescriptionId: 'rx', medicationId: 'med-paracetamol' })).resolves.toMatchObject({ items: [] });

    await seedRx(ctx, P.SIGNED);
    await expect(useCase.execute(actors.doctor1, { prescriptionId: 'rx', medicationId: 'med-paracetamol' })).rejects.toMatchObject({ code: 'BR-06' });
  });
});
