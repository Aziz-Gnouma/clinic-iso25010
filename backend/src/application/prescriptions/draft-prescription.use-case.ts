import { Prescription } from '../../domain/prescription/prescription';
import { Actor, findOrFail, requireDoctorId } from '../shared/actor';
import { PrescriptionDeps } from './prescription.deps';
import { PrescriptionView, toPrescriptionView } from './prescription.view';

export class DraftPrescriptionUseCase {
  constructor(
    private readonly deps: Pick<PrescriptionDeps, 'prescriptions' | 'appointments' | 'clock' | 'ids' | 'audit' | 'uow'>,
  ) {}

  async execute(actor: Actor, command: { appointmentId: string }): Promise<PrescriptionView> {
    const doctorId = requireDoctorId(actor);
    const { prescriptions, appointments, clock, ids, audit, uow } = this.deps;

    return uow.run(async () => {
      const appointment = await findOrFail(
        appointments.findById(command.appointmentId),
        'Appointment',
        command.appointmentId,
      );
      const prescription = Prescription.draftFor(appointment, doctorId, ids.next()); // BR-05
      await prescriptions.save(prescription);
      await audit.record({
        actorId: actor.userId,
        action: 'PRESCRIPTION_DRAFTED',
        entityType: 'Prescription',
        entityId: prescription.id,
        at: clock.now(),
        details: { appointmentId: appointment.id },
      });
      return toPrescriptionView(prescription);
    });
  }
}
