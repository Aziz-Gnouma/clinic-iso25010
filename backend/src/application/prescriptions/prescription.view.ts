import { Prescription, PrescriptionItem, PrescriptionStatus } from '../../domain/prescription/prescription';

export interface PrescriptionView {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  status: PrescriptionStatus;
  signedAt: string | null;
  items: PrescriptionItem[];
}

export function toPrescriptionView(prescription: Prescription): PrescriptionView {
  return {
    id: prescription.id,
    appointmentId: prescription.appointmentId,
    patientId: prescription.patientId,
    doctorId: prescription.doctorId,
    status: prescription.status,
    signedAt: prescription.signedAt?.toISOString() ?? null,
    items: [...prescription.items],
  };
}
