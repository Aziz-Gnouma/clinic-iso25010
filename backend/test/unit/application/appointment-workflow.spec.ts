import {
  AdvanceAppointmentUseCase,
  AppointmentAction,
} from '../../../src/application/appointments/advance-appointment.use-case';
import { CancelAppointmentUseCase } from '../../../src/application/appointments/cancel-appointment.use-case';
import { Actor } from '../../../src/application/shared/actor';
import { AppointmentStatus as S } from '../../../src/domain/scheduling/appointment';
import { anAppointment, MONDAY_10H, slotAt } from '../../support/domain-builders';
import { actors, makeContext, TestContext } from '../../support/in-memory';

describe('Appointment workflow use cases', () => {
  let ctx: TestContext;
  let advance: AdvanceAppointmentUseCase;
  let cancel: CancelAppointmentUseCase;

  const seed = (status: S) => {
    const apt = anAppointment({ id: 'apt', patientId: 'pat-1', doctorId: 'doc-1', status, slot: slotAt(MONDAY_10H) });
    ctx.appointments.seed(apt);
    return apt.id;
  };
  const statusOf = async (id: string) => (await ctx.appointments.findById(id))?.status;
  const run = (actor: Actor, action: AppointmentAction, id = 'apt') => advance.execute(actor, { appointmentId: id, action });

  beforeEach(() => {
    ctx = makeContext();
    advance = new AdvanceAppointmentUseCase(ctx);
    cancel = new CancelAppointmentUseCase(ctx);
  });

  describe('AdvanceAppointmentUseCase', () => {
    it('runs the full workflow with the right role at each step and audits every step', async () => {
      const id = seed(S.REQUESTED);
      await run(actors.receptionist, 'confirm');
      await run(actors.receptionist, 'check-in');
      await run(actors.doctor1, 'complete');

      expect(await statusOf(id)).toBe(S.COMPLETED);
      expect(ctx.audit.actions()).toEqual([
        'APPOINTMENT_CONFIRMED',
        'APPOINTMENT_CHECKED_IN',
        'APPOINTMENT_COMPLETED',
      ]);
    });

    it.each<[string, Actor, AppointmentAction, S]>([
      ['a doctor confirming', actors.doctor1, 'confirm', S.REQUESTED],
      ['a receptionist completing', actors.receptionist, 'complete', S.CHECKED_IN],
      ['a patient checking in', actors.patient1, 'check-in', S.CONFIRMED],
      ['another doctor completing', actors.doctor2, 'complete', S.CHECKED_IN],
    ])('forbids %s', async (_label, actor, action, status) => {
      seed(status);
      await expect(run(actor, action)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(await statusOf('apt')).toBe(status);
    });

    it('surfaces illegal transitions from the domain', async () => {
      seed(S.REQUESTED);
      await expect(run(actors.doctor1, 'complete')).rejects.toMatchObject({ code: 'STATE_TRANSITION' });
    });

    it('BR-09 uses the injected clock for no-shows', async () => {
      seed(S.CONFIRMED);
      await expect(run(actors.receptionist, 'no-show')).rejects.toMatchObject({ code: 'BR-09' });
      ctx.clock.current = new Date('2026-11-16T10:00:00Z');
      await run(actors.receptionist, 'no-show');
      expect(await statusOf('apt')).toBe(S.NO_SHOW);
    });

    it('returns NOT_FOUND for an unknown appointment', async () => {
      await expect(run(actors.admin, 'confirm', 'ghost')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('CancelAppointmentUseCase', () => {
    const cancelAs = (actor: Actor) => cancel.execute(actor, { appointmentId: 'apt', reason: 'Cannot come' });

    it('lets a patient cancel their own appointment with enough notice', async () => {
      seed(S.CONFIRMED);
      const view = await cancelAs(actors.patient1);
      expect(view).toMatchObject({ status: S.CANCELLED, cancellationReason: 'Cannot come' });
      expect(ctx.audit.entries[0]).toMatchObject({ action: 'APPOINTMENT_CANCELLED', details: { byRole: 'PATIENT' } });
    });

    it("forbids a patient from cancelling someone else's appointment", async () => {
      seed(S.CONFIRMED);
      await expect(cancelAs(actors.patient2)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('forbids a doctor from cancelling a colleague appointment', async () => {
      seed(S.CONFIRMED);
      await expect(cancelAs(actors.doctor2)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('BR-04 refuses a late patient cancellation but allows the receptionist', async () => {
      seed(S.CONFIRMED);
      ctx.clock.current = new Date('2026-11-15T20:00:00Z'); // 13h before
      await expect(cancelAs(actors.patient1)).rejects.toMatchObject({ code: 'BR-04' });
      await expect(cancelAs(actors.receptionist)).resolves.toMatchObject({ status: S.CANCELLED });
    });
  });
});
