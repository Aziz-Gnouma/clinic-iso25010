import { Appointment, AppointmentStatus } from '../../domain/scheduling/appointment';

/** Output model of the appointment use cases: plain, serialisable, no behaviour. */
export interface AppointmentView {
  id: string;
  patientId: string;
  doctorId: string;
  start: string;
  end: string;
  status: AppointmentStatus;
  reason: string;
  cancellationReason: string | null;
}

export function toAppointmentView(appointment: Appointment): AppointmentView {
  return {
    id: appointment.id,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    start: appointment.slot.start.toISOString(),
    end: appointment.slot.end.toISOString(),
    status: appointment.status,
    reason: appointment.reason,
    cancellationReason: appointment.cancellationReason,
  };
}
