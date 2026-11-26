/** Read-only lookups the use cases need from other modules. */
export interface DoctorDirectory {
  exists(doctorId: string): Promise<boolean>;
}

export interface MedicationCatalog {
  exists(medicationId: string): Promise<boolean>;
}

export const DOCTOR_DIRECTORY = Symbol('DoctorDirectory');
export const MEDICATION_CATALOG = Symbol('MedicationCatalog');
