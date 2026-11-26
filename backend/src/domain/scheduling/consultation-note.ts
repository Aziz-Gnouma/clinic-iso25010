import { BusinessRuleViolation, ValidationError } from '../shared/domain-error';
import { Appointment, AppointmentStatus } from './appointment';

const MAX_NOTE_LENGTH = 5000;
const NOTE_ALLOWED_STATUSES: ReadonlySet<AppointmentStatus> = new Set([
  AppointmentStatus.CHECKED_IN,
  AppointmentStatus.COMPLETED,
]);

export interface ConsultationNoteProps {
  id: string;
  appointmentId: string;
  doctorId: string;
  content: string;
  createdAt: Date;
}

/** BR-10: clinical notes are written by the appointment's doctor, once the patient has checked in. */
export class ConsultationNote {
  private constructor(public readonly props: Readonly<ConsultationNoteProps>) {}

  static write(appointment: Appointment, doctorId: string, input: { id: string; content: string; now: Date }) {
    if (appointment.doctorId !== doctorId) {
      throw new BusinessRuleViolation('BR-10', "Only the appointment's doctor can write clinical notes");
    }
    if (!NOTE_ALLOWED_STATUSES.has(appointment.status)) {
      throw new BusinessRuleViolation('BR-10', 'Notes require a checked-in or completed appointment');
    }
    const content = input.content.trim();
    if (content.length === 0 || content.length > MAX_NOTE_LENGTH) {
      throw new ValidationError(`Note must be 1-${MAX_NOTE_LENGTH} characters`);
    }
    return new ConsultationNote({
      id: input.id,
      appointmentId: appointment.id,
      doctorId,
      content,
      createdAt: new Date(input.now.getTime()),
    });
  }
}
