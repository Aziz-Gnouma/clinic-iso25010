import { AppointmentStatus } from '../../domain/scheduling/appointment';
import { PrescriptionStatus } from '../../domain/prescription/prescription';

export interface MedicalRecordView {
  patient: {
    id: string;
    nationalId: string;
    firstName: string;
    lastName: string;
    birthDate: string;
    email: string;
    phone: string;
  };
  appointments: Array<{
    id: string;
    start: string;
    end: string;
    status: AppointmentStatus;
    reason: string;
    doctorName: string;
    notes: Array<{ id: string; content: string; createdAt: string }>;
  }>;
  prescriptions: Array<{
    id: string;
    appointmentId: string;
    status: PrescriptionStatus;
    signedAt: string | null;
    doctorName: string;
    items: Array<{ medicationId: string; medicationName: string; dosage: string; quantity: number; durationDays: number }>;
  }>;
}

/** Read-side port: assembling a record is a query, not a domain operation. */
export interface MedicalRecordReader {
  read(patientId: string): Promise<MedicalRecordView | null>;
  /** True if the doctor has (or had) at least one appointment with the patient. */
  hasCareRelationship(doctorId: string, patientId: string): Promise<boolean>;
}

export const MEDICAL_RECORD_READER = Symbol('MedicalRecordReader');
