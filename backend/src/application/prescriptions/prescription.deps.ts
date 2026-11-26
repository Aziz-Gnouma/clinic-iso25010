import { Prescription } from '../../domain/prescription/prescription';
import { PrescriptionRepository } from '../../domain/prescription/prescription.repository';
import { AppointmentRepository } from '../../domain/scheduling/appointment.repository';
import { AuditLog } from '../ports/audit-log';
import { Clock } from '../ports/clock';
import { MedicationCatalog } from '../ports/directories';
import { IdGenerator } from '../ports/id-generator';
import { UnitOfWork } from '../ports/unit-of-work';
import { ForbiddenError } from '../shared/application-error';
import { Actor, findOrFail, requireDoctorId } from '../shared/actor';

export interface PrescriptionDeps {
  prescriptions: PrescriptionRepository;
  appointments: AppointmentRepository;
  medications: MedicationCatalog;
  clock: Clock;
  ids: IdGenerator;
  audit: AuditLog;
  uow: UnitOfWork;
}

/** Loads a prescription and checks the actor is the doctor who wrote it. */
export async function loadOwnPrescription(
  prescriptions: PrescriptionRepository,
  actor: Actor,
  prescriptionId: string,
): Promise<Prescription> {
  const doctorId = requireDoctorId(actor);
  const prescription = await findOrFail(prescriptions.findById(prescriptionId), 'Prescription', prescriptionId);
  if (prescription.doctorId !== doctorId) {
    throw new ForbiddenError('Only the prescribing doctor can modify this prescription');
  }
  return prescription;
}
