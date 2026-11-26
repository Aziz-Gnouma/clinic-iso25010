import { Prescription } from './prescription';

export interface PrescriptionRepository {
  findById(id: string): Promise<Prescription | null>;
  save(prescription: Prescription): Promise<void>;
}

export const PRESCRIPTION_REPOSITORY = Symbol('PrescriptionRepository');
