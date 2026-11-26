import {
  BookAppointmentCommand,
  BookAppointmentUseCase,
} from '../../../src/application/appointments/book-appointment.use-case';
import { AppointmentStatus } from '../../../src/domain/scheduling/appointment';
import { anAppointment, MONDAY_10H, slotAt } from '../../support/domain-builders';
import { actors, makeContext, TestContext } from '../../support/in-memory';

const command = (overrides: Partial<BookAppointmentCommand> = {}): BookAppointmentCommand => ({
  patientId: 'pat-1',
  doctorId: 'doc-1',
  start: new Date(MONDAY_10H),
  durationMinutes: 30,
  reason: 'Persistent cough',
  ...overrides,
});

describe('BookAppointmentUseCase', () => {
  let ctx: TestContext;
  let useCase: BookAppointmentUseCase;

  beforeEach(() => {
    ctx = makeContext();
    useCase = new BookAppointmentUseCase(ctx);
  });

  it('books a REQUESTED appointment, persists it and audits it', async () => {
    const view = await useCase.execute(actors.receptionist, command());

    expect(view).toMatchObject({
      status: AppointmentStatus.REQUESTED,
      start: '2026-11-16T09:00:00.000Z',
      end: '2026-11-16T09:30:00.000Z',
    });
    expect((await ctx.appointments.findById(view.id))?.status).toBe(AppointmentStatus.REQUESTED);
    expect(ctx.audit.actions()).toEqual(['APPOINTMENT_BOOKED']);
  });

  it('lets a patient book for themselves', async () => {
    await expect(useCase.execute(actors.patient1, command())).resolves.toBeDefined();
  });

  it('forbids a patient from booking for someone else', async () => {
    await expect(useCase.execute(actors.patient2, command())).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('forbids doctors from booking (front-desk responsibility)', async () => {
    await expect(useCase.execute(actors.doctor1, command())).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it.each([
    ['patient', { patientId: 'ghost' }],
    ['doctor', { doctorId: 'ghost' }],
  ])('returns NOT_FOUND for an unknown %s', async (_label, overrides) => {
    await expect(useCase.execute(actors.admin, command(overrides))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('BR-01 rejects a slot already taken at this doctor', async () => {
    ctx.appointments.seed(anAppointment({ patientId: 'pat-2', doctorId: 'doc-1', slot: slotAt(MONDAY_10H) }));
    await expect(useCase.execute(actors.admin, command())).rejects.toMatchObject({ code: 'BR-01' });
  });

  it('BR-01 two consecutive bookings of the same slot: the second one fails', async () => {
    await useCase.execute(actors.admin, command());
    await expect(useCase.execute(actors.admin, command({ patientId: 'pat-2' }))).rejects.toMatchObject({
      code: 'BR-01',
    });
  });

  it('BR-02 rejects an overlapping appointment of the patient at another doctor', async () => {
    ctx.appointments.seed(anAppointment({ patientId: 'pat-1', doctorId: 'doc-2', slot: slotAt(MONDAY_10H) }));
    await expect(useCase.execute(actors.admin, command())).rejects.toMatchObject({ code: 'BR-02' });
  });

  it('BR-08 rejects a fourth upcoming appointment', async () => {
    ctx.appointments.seed(
      ...['2026-11-17T09:00:00Z', '2026-11-18T09:00:00Z', '2026-11-19T09:00:00Z'].map((iso) =>
        anAppointment({ patientId: 'pat-1', doctorId: 'doc-2', slot: slotAt(iso) }),
      ),
    );
    await expect(useCase.execute(actors.admin, command())).rejects.toMatchObject({ code: 'BR-08' });
  });

  it('BR-03 rejects a slot outside opening hours', async () => {
    await expect(
      useCase.execute(actors.admin, command({ start: new Date('2026-11-16T18:00:00Z') })),
    ).rejects.toMatchObject({ code: 'BR-03' });
  });

  it('does not persist the appointment if the audit write fails', async () => {
    ctx.audit.failNext = true;
    await expect(useCase.execute(actors.admin, command())).rejects.toThrow();
    expect(await ctx.appointments.findByDoctorBetween('doc-1', new Date(0), new Date('2100-01-01'))).toHaveLength(0);
  });
});
