import { Appointment } from '../../domain/scheduling/appointment';
import { Role } from '../../domain/shared/role';
import { AuditAction } from '../ports/audit-log';
import { Actor, assertDoctorOwnership, assertRole, findOrFail } from '../shared/actor';
import { AppointmentDeps } from './appointment.deps';
import { AppointmentView, toAppointmentView } from './appointment.view';

export type AppointmentAction = 'confirm' | 'check-in' | 'complete' | 'no-show';

interface ActionRule {
  roles: readonly Role[];
  audit: AuditAction;
  apply(appointment: Appointment, now: Date): void;
}

/** Who may trigger which workflow step. Cancellation has its own use case (needs a reason + BR-04). */
export const APPOINTMENT_ACTIONS: Readonly<Record<AppointmentAction, ActionRule>> = {
  confirm: {
    roles: [Role.RECEPTIONIST, Role.ADMIN],
    audit: 'APPOINTMENT_CONFIRMED',
    apply: (a) => a.confirm(),
  },
  'check-in': {
    roles: [Role.RECEPTIONIST, Role.ADMIN, Role.DOCTOR],
    audit: 'APPOINTMENT_CHECKED_IN',
    apply: (a) => a.checkIn(),
  },
  complete: {
    roles: [Role.DOCTOR],
    audit: 'APPOINTMENT_COMPLETED',
    apply: (a) => a.complete(),
  },
  'no-show': {
    roles: [Role.RECEPTIONIST, Role.ADMIN, Role.DOCTOR],
    audit: 'APPOINTMENT_NO_SHOW',
    apply: (a, now) => a.markNoShow(now),
  },
};

export interface AdvanceAppointmentCommand {
  appointmentId: string;
  action: AppointmentAction;
}

export class AdvanceAppointmentUseCase {
  constructor(private readonly deps: Pick<AppointmentDeps, 'appointments' | 'clock' | 'audit' | 'uow'>) {}

  async execute(actor: Actor, command: AdvanceAppointmentCommand): Promise<AppointmentView> {
    const rule = APPOINTMENT_ACTIONS[command.action];
    assertRole(actor, rule.roles);
    const { appointments, clock, audit, uow } = this.deps;

    return uow.run(async () => {
      const appointment = await findOrFail(
        appointments.findById(command.appointmentId),
        'Appointment',
        command.appointmentId,
      );
      assertDoctorOwnership(actor, appointment.doctorId);

      const now = clock.now();
      rule.apply(appointment, now);
      await appointments.save(appointment);
      await audit.record({
        actorId: actor.userId,
        action: rule.audit,
        entityType: 'Appointment',
        entityId: appointment.id,
        at: now,
      });
      return toAppointmentView(appointment);
    });
  }
}
