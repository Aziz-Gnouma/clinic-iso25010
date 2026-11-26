import { Patient } from './patient';

export interface PatientRepository {
  findById(id: string): Promise<Patient | null>;
  findByNationalId(nationalId: string): Promise<Patient | null>;
  findByEmail(email: string): Promise<Patient | null>;
  save(patient: Patient): Promise<void>;
}

export const PATIENT_REPOSITORY = Symbol('PatientRepository');
