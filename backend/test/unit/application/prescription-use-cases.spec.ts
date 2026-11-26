import { AddPrescriptionItemUseCase } from '../../../src/application/prescriptions/add-prescription-item.use-case';
import { DraftPrescriptionUseCase } from '../../../src/application/prescriptions/draft-prescription.use-case';
import { SignPrescriptionUseCase } from '../../../src/application/prescriptions/sign-prescription.use-case';
import { Actor } from '../../../src/application/shared/actor';
import { PrescriptionItem, PrescriptionStatus } from '../../../src/domain/prescription/prescription';
import { AppointmentStatus } from '../../../src/domain/scheduling/appointment';
import { anAppointment, NOW } from '../../support/domain-builders';
import { actors, makeContext, TestContext } from '../../support/in-memory';

const item: PrescriptionItem = { medicationId: 'med-paracetamol', dosage: '1g x3/day', quantity: 1, durationDays: 5 };

describe('Prescription use cases', () => {
  let ctx: TestContext;
  let draft: DraftPrescriptionUseCase;
  let addItem: AddPrescriptionItemUseCase;
  let sign: SignPrescriptionUseCase;

  const draftAs = (actor: Actor) => draft.execute(actor, { appointmentId: 'apt' });

  beforeEach(() => {
    ctx = makeContext();
    draft = new DraftPrescriptionUseCase(ctx);
    addItem = new AddPrescriptionItemUseCase(ctx);
    sign = new SignPrescriptionUseCase(ctx);
    ctx.appointments.seed(anAppointment({ id: 'apt', doctorId: 'doc-1', status: AppointmentStatus.COMPLETED }));
  });

  it('drafts, fills and signs a prescription, auditing draft and signature', async () => {
    const { id } = await draftAs(actors.doctor1);
    await addItem.execute(actors.doctor1, { prescriptionId: id, item });
    const signed = await sign.execute(actors.doctor1, { prescriptionId: id });

    expect(signed).toMatchObject({ status: PrescriptionStatus.SIGNED, signedAt: NOW.toISOString(), patientId: 'pat-1' });
    expect(signed.items).toHaveLength(1);
    expect(ctx.audit.actions()).toEqual(['PRESCRIPTION_DRAFTED', 'PRESCRIPTION_SIGNED']);
  });

  it.each([
    ['receptionist', actors.receptionist],
    ['admin', actors.admin],
    ['patient', actors.patient1],
  ])('forbids a %s from drafting', async (_label, actor) => {
    await expect(draftAs(actor)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('BR-05 refuses a doctor who did not run the appointment', async () => {
    await expect(draftAs(actors.doctor2)).rejects.toMatchObject({ code: 'BR-05' });
  });

  it('forbids another doctor from editing or signing', async () => {
    const { id } = await draftAs(actors.doctor1);
    await expect(addItem.execute(actors.doctor2, { prescriptionId: id, item })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(sign.execute(actors.doctor2, { prescriptionId: id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('returns NOT_FOUND for an unknown medication', async () => {
    const { id } = await draftAs(actors.doctor1);
    await expect(
      addItem.execute(actors.doctor1, { prescriptionId: id, item: { ...item, medicationId: 'med-unknown' } }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('BR-06 keeps a signed prescription frozen in storage', async () => {
    const { id } = await draftAs(actors.doctor1);
    await addItem.execute(actors.doctor1, { prescriptionId: id, item });
    await sign.execute(actors.doctor1, { prescriptionId: id });

    await expect(
      addItem.execute(actors.doctor1, { prescriptionId: id, item: { ...item, medicationId: 'med-amoxicillin' } }),
    ).rejects.toMatchObject({ code: 'BR-06' });
    expect((await ctx.prescriptions.findById(id))?.items).toHaveLength(1);
  });

  it('BR-06 refuses to sign an empty prescription and leaves it in DRAFT', async () => {
    const { id } = await draftAs(actors.doctor1);
    await expect(sign.execute(actors.doctor1, { prescriptionId: id })).rejects.toMatchObject({ code: 'BR-06' });
    expect((await ctx.prescriptions.findById(id))?.status).toBe(PrescriptionStatus.DRAFT);
  });
});
