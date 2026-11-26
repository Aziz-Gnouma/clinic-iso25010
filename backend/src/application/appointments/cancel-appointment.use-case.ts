import { Actor, assertDoctorOwnership, assertPatientOwnership, findOrFail } from '../shared/actor';
import { AppointmentDeps } from './appointment.deps';
import { AppointmentView, toAppointmentView } from './appointment.view';

export interface CancelAppointmentCommand {
  appointmentId: string;
  reason: string;
}

export class CancelAppointmentUseCase {
  constructor(private readonly deps: Pick<AppointmentDeps, 'appointments' | 'clock' | 'audit' | 'uow'>) {}

  async execute(actor: Actor, command: CancelAppointmentCommand): Promise<AppointmentView> {
    const { appointments, clock, audit, uow } = this.deps;

    return uow.run(async () => {
      const appointment = await findOrFail(
        appointments.findById(command.appointmentId),
        'Appointment',
        command.appointmentId,
      );
      assertPatientOwnership(actor, appointment.patientId);
      assertDoctorOwnership(actor, appointment.doctorId);

      const now = clock.now();
      appointment.cancel(actor.role, command.reason, now); // BR-04 decided by the domain
      await appointments.save(appointment);
      await audit.record({
        actorId: actor.userId,
        action: 'APPOINTMENT_CANCELLED',
        entityType: 'Appointment',
        entityId: appointment.id,
        at: now,
        details: { byRole: actor.role },
      });
      return toAppointmentView(appointment);
    });
  }
}
