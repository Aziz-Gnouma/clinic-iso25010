import { Appointment } from '../../domain/scheduling/appointment';
import { SchedulingPolicy } from '../../domain/scheduling/scheduling-policy';
import { TimeSlot } from '../../domain/scheduling/time-slot';
import { Role } from '../../domain/shared/role';
import { NotFoundError } from '../shared/application-error';
import { Actor, assertPatientOwnership, assertRole, findOrFail } from '../shared/actor';
import { AppointmentDeps } from './appointment.deps';
import { AppointmentView, toAppointmentView } from './appointment.view';

export interface BookAppointmentCommand {
  patientId: string;
  doctorId: string;
  start: Date;
  durationMinutes: number;
  reason: string;
}

export class BookAppointmentUseCase {
  constructor(
    private readonly deps: AppointmentDeps,
    private readonly policy: SchedulingPolicy = new SchedulingPolicy(),
  ) {}

  async execute(actor: Actor, command: BookAppointmentCommand): Promise<AppointmentView> {
    assertRole(actor, [Role.PATIENT, Role.RECEPTIONIST, Role.ADMIN]);
    assertPatientOwnership(actor, command.patientId);
    const slot = TimeSlot.create(command.start, command.durationMinutes);
    const { appointments, patients, doctors, clock, ids, audit, uow } = this.deps;

    return uow.run(async () => {
      await findOrFail(patients.findById(command.patientId), 'Patient', command.patientId);
      if (!(await doctors.exists(command.doctorId))) throw new NotFoundError('Doctor', command.doctorId);

      const now = clock.now();
      this.policy.assertCanBook({
        slot,
        now,
        doctorAgenda: await appointments.findByDoctorBetween(command.doctorId, slot.start, slot.end),
        patientAgenda: await appointments.findByPatientFrom(command.patientId, now),
      });

      const appointment = Appointment.request({ ...command, id: ids.next(), slot });
      await appointments.save(appointment);
      await audit.record({
        actorId: actor.userId,
        action: 'APPOINTMENT_BOOKED',
        entityType: 'Appointment',
        entityId: appointment.id,
        at: now,
        details: { doctorId: command.doctorId, start: slot.start.toISOString() },
      });
      return toAppointmentView(appointment);
    });
  }
}
