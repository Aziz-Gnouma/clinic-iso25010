export type Role = 'ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'PATIENT';
export type AppointmentStatus = 'REQUESTED' | 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type PrescriptionStatus = 'DRAFT' | 'SIGNED' | 'DISPENSED' | 'CANCELLED';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  doctorId: string | null;
  patientId: string | null;
}

export interface Session {
  accessToken: string;
  expiresIn: string;
  user: User;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PatientSummary {
  id: string;
  nationalId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  birthDate: string;
}

export interface PatientDetail extends PatientSummary {
  userId: string | null;
  createdAt: string;
  _count: { appointments: number; prescriptions: number };
}

export interface AppointmentItem {
  id: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  reason: string;
  cancellationReason: string | null;
  patient: { id: string; firstName: string; lastName: string; nationalId: string };
  doctor: { id: string; user: { fullName: string } };
}

export interface Doctor {
  id: string;
  licenseNumber: string;
  user: { id: string; fullName: string; email: string; isActive: boolean };
  specialties: Array<{ specialty: { id: string; name: string } }>;
}

export interface Medication {
  id: string;
  name: string;
  form: string;
  strength: string;
  isActive: boolean;
}

export interface PrescriptionDetail {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  status: PrescriptionStatus;
  signedAt: string | null;
  createdAt: string;
  patient: { firstName: string; lastName: string; nationalId: string };
  doctor: { user: { fullName: string } };
  items: Array<{
    medicationId: string;
    dosage: string;
    quantity: number;
    durationDays: number;
    medication: { name: string; form: string; strength: string };
  }>;
}

export interface MedicalRecord {
  patient: { id: string; nationalId: string; firstName: string; lastName: string; birthDate: string; email: string; phone: string };
  appointments: Array<{
    id: string;
    start: string;
    status: AppointmentStatus;
    reason: string;
    doctorName: string;
    notes: Array<{ id: string; content: string; createdAt: string }>;
  }>;
  prescriptions: Array<{
    id: string;
    status: PrescriptionStatus;
    signedAt: string | null;
    doctorName: string;
    items: Array<{ medicationName: string; dosage: string; quantity: number; durationDays: number }>;
  }>;
}

export interface DashboardSummary {
  period: { from: string; to: string };
  appointments: { total: number; byStatus: Partial<Record<AppointmentStatus, number>>; completionRate: number; noShowRate: number };
  perDoctor: Array<{ doctorId: string; doctorName: string; total: number }>;
  daily: Array<{ day: string; total: number }>;
  topMedications: Array<{ name: string; prescribed: number }>;
  totals: { patients: number; signedPrescriptions: number };
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  lockedUntil: string | null;
  doctor: { id: string; licenseNumber: string } | null;
  patient: { id: string } | null;
}

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown> | null;
  at: string;
  actor: { email: string; fullName: string; role: Role } | null;
}
