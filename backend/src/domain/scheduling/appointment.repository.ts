import { Appointment } from './appointment';

/** Port implemented by the infrastructure layer (Prisma). */
export interface AppointmentRepository {
  findById(id: string): Promise<Appointment | null>;
  /** Appointments of a doctor whose slot intersects [from, to). */
  findByDoctorBetween(doctorId: string, from: Date, to: Date): Promise<Appointment[]>;
  /** Appointments of a patient whose slot ends after `from` (includes one in progress). */
  findByPatientFrom(patientId: string, from: Date): Promise<Appointment[]>;
  save(appointment: Appointment): Promise<void>;
}

export const APPOINTMENT_REPOSITORY = Symbol('AppointmentRepository');
