import { ConsultationNote } from '../../domain/scheduling/consultation-note';
import { ConsultationNoteRepository } from '../../domain/scheduling/consultation-note.repository';
import { Actor, findOrFail, requireDoctorId } from '../shared/actor';
import { AppointmentDeps } from './appointment.deps';

export class AddConsultationNoteUseCase {
  constructor(
    private readonly deps: Pick<AppointmentDeps, 'appointments' | 'clock' | 'ids' | 'audit' | 'uow'> & {
      notes: ConsultationNoteRepository;
    },
  ) {}

  async execute(actor: Actor, command: { appointmentId: string; content: string }): Promise<{ id: string }> {
    const doctorId = requireDoctorId(actor);
    const { appointments, notes, clock, ids, audit, uow } = this.deps;

    return uow.run(async () => {
      const appointment = await findOrFail(
        appointments.findById(command.appointmentId),
        'Appointment',
        command.appointmentId,
      );
      const now = clock.now();
      const note = ConsultationNote.write(appointment, doctorId, { id: ids.next(), content: command.content, now }); // BR-10
      await notes.add(note);
      await audit.record({
        actorId: actor.userId,
        action: 'CONSULTATION_NOTE_ADDED',
        entityType: 'Appointment',
        entityId: appointment.id,
        at: now,
      });
      return { id: note.props.id };
    });
  }
}
