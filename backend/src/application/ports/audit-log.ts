export type AuditAction =
  | 'LOGIN_SUCCEEDED'
  | 'LOGIN_FAILED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'PATIENT_REGISTERED'
  | 'PATIENT_UPDATED'
  | 'PATIENT_DELETED'
  | 'MEDICAL_RECORD_VIEWED'
  | 'CONSULTATION_NOTE_ADDED'
  | 'APPOINTMENT_BOOKED'
  | 'APPOINTMENT_CONFIRMED'
  | 'APPOINTMENT_CHECKED_IN'
  | 'APPOINTMENT_COMPLETED'
  | 'APPOINTMENT_NO_SHOW'
  | 'APPOINTMENT_CANCELLED'
  | 'PRESCRIPTION_DRAFTED'
  | 'PRESCRIPTION_SIGNED'
  | 'PRESCRIPTION_DISPENSED'
  | 'PRESCRIPTION_CANCELLED'
  | 'MEDICATION_CHANGED';

export type AuditedEntity = 'Patient' | 'Appointment' | 'Prescription' | 'User' | 'Medication';

export interface AuditEntry {
  actorId: string | null;
  action: AuditAction;
  entityType: AuditedEntity;
  entityId: string;
  at: Date;
  /** Non-medical context only: never put clinical data in the audit trail. */
  details?: Readonly<Record<string, string | number | boolean | null>>;
}

/** Append-only journal of sensitive actions (who did what, when). */
export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
}

export const AUDIT_LOG = Symbol('AuditLog');
