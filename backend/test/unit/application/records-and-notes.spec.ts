import { AddConsultationNoteUseCase } from '../../../src/application/appointments/add-consultation-note.use-case';
import { UpdatePatientContactUseCase } from '../../../src/application/patients/update-patient-contact.use-case';
import { GetMedicalRecordUseCase } from '../../../src/application/records/get-medical-record.use-case';
import { MedicalRecordReader, MedicalRecordView } from '../../../src/application/records/medical-record';
import { PrescriptionStatus } from '../../../src/domain/prescription/prescription';
import { AppointmentStatus } from '../../../src/domain/scheduling/appointment';
import { anAppointment } from '../../support/domain-builders';
import { actors, InMemoryNotes, makeContext, TestContext } from '../../support/in-memory';

const record: MedicalRecordView = {
  patient: { id: 'pat-1', nationalId: '11111111', firstName: 'A', lastName: 'B', birthDate: '1990-01-01', email: 'a@b.tn', phone: '22333444' },
  appointments: [],
  prescriptions: (['DRAFT', 'SIGNED', 'DISPENSED', 'CANCELLED'] as PrescriptionStatus[]).map((status, i) => ({
    id: `rx-${i}`, appointmentId: 'apt', status, signedAt: null, doctorName: 'Dr', items: [],
  })),
};

class FakeRecords implements MedicalRecordReader {
  async read(patientId: string) {
    return patientId === 'pat-1' ? record : null;
  }
  async hasCareRelationship(doctorId: string) {
    return doctorId === 'doc-1';
  }
}

describe('GetMedicalRecordUseCase (SEC-02 least privilege)', () => {
  let ctx: TestContext;
  let useCase: GetMedicalRecordUseCase;

  beforeEach(() => {
    ctx = makeContext();
    useCase = new GetMedicalRecordUseCase({ ...ctx, records: new FakeRecords() });
  });

  it('lets a treating doctor read the full record and audits the access', async () => {
    const view = await useCase.execute(actors.doctor1, 'pat-1');
    expect(view.prescriptions).toHaveLength(4);
    expect(ctx.audit.entries[0]).toMatchObject({ action: 'MEDICAL_RECORD_VIEWED', actorId: 'u-doc1', entityId: 'pat-1' });
  });

  it('refuses a doctor without a care relationship', async () => {
    await expect(useCase.execute(actors.doctor2, 'pat-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it.each([['receptionist', actors.receptionist], ['admin', actors.admin]])('refuses the %s', async (_l, actor) => {
    await expect(useCase.execute(actor, 'pat-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ctx.audit.entries).toHaveLength(0);
  });

  it('shows a patient only signed/dispensed prescriptions of their own record', async () => {
    const view = await useCase.execute(actors.patient1, 'pat-1');
    expect(view.prescriptions.map((p) => p.status)).toEqual(['SIGNED', 'DISPENSED']);
    await expect(useCase.execute(actors.patient2, 'pat-1')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('returns NOT_FOUND for an unknown patient', async () => {
    await expect(useCase.execute(actors.patient2, 'pat-2')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('AddConsultationNoteUseCase (BR-10)', () => {
  let ctx: TestContext;
  let notes: InMemoryNotes;
  let useCase: AddConsultationNoteUseCase;

  beforeEach(() => {
    ctx = makeContext();
    notes = new InMemoryNotes();
    useCase = new AddConsultationNoteUseCase({ ...ctx, notes });
  });

  it('stores a trimmed note for a checked-in appointment and audits it', async () => {
    ctx.appointments.seed(anAppointment({ id: 'apt', status: AppointmentStatus.CHECKED_IN }));
    await useCase.execute(actors.doctor1, { appointmentId: 'apt', content: '  BP 12/8  ' });
    expect(notes.notes[0]?.props.content).toBe('BP 12/8');
    expect(ctx.audit.actions()).toEqual(['CONSULTATION_NOTE_ADDED']);
  });

  it.each([AppointmentStatus.REQUESTED, AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED])(
    'refuses a note on a %s appointment',
    async (status) => {
      ctx.appointments.seed(anAppointment({ id: 'apt', status }));
      await expect(useCase.execute(actors.doctor1, { appointmentId: 'apt', content: 'x' })).rejects.toMatchObject({ code: 'BR-10' });
    },
  );

  it("refuses a colleague's appointment, a non-doctor and an empty note", async () => {
    ctx.appointments.seed(anAppointment({ id: 'apt', status: AppointmentStatus.COMPLETED }));
    await expect(useCase.execute(actors.doctor2, { appointmentId: 'apt', content: 'x' })).rejects.toMatchObject({ code: 'BR-10' });
    await expect(useCase.execute(actors.receptionist, { appointmentId: 'apt', content: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(useCase.execute(actors.doctor1, { appointmentId: 'apt', content: '   ' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('UpdatePatientContactUseCase', () => {
  let ctx: TestContext;
  let useCase: UpdatePatientContactUseCase;

  beforeEach(() => {
    ctx = makeContext();
    useCase = new UpdatePatientContactUseCase(ctx);
  });

  it('updates contact details (patient on own record) and audits', async () => {
    await useCase.execute(actors.patient1, { patientId: 'pat-1', email: 'New@Mail.tn', phone: '99888777' });
    expect((await ctx.patients.findById('pat-1'))?.email).toBe('new@mail.tn');
    expect(ctx.audit.actions()).toEqual(['PATIENT_UPDATED']);
  });

  it('keeps the same email without conflict', async () => {
    await expect(useCase.execute(actors.receptionist, { patientId: 'pat-1', email: 'pat-1@mail.tn', phone: '99888777' })).resolves.toBeUndefined();
  });

  it("BR-07 refuses another patient's email", async () => {
    await expect(
      useCase.execute(actors.receptionist, { patientId: 'pat-1', email: 'pat-2@mail.tn', phone: '99888777' }),
    ).rejects.toMatchObject({ code: 'BR-07' });
  });

  it('refuses a patient editing someone else, and doctors', async () => {
    await expect(useCase.execute(actors.patient2, { patientId: 'pat-1', email: 'x@y.tn', phone: '99888777' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(useCase.execute(actors.doctor1, { patientId: 'pat-1', email: 'x@y.tn', phone: '99888777' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
