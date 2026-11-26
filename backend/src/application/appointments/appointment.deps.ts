import { PatientRepository } from '../../domain/patient/patient.repository';
import { AppointmentRepository } from '../../domain/scheduling/appointment.repository';
import { AuditLog } from '../ports/audit-log';
import { Clock } from '../ports/clock';
import { DoctorDirectory } from '../ports/directories';
import { IdGenerator } from '../ports/id-generator';
import { UnitOfWork } from '../ports/unit-of-work';

export interface AppointmentDeps {
  appointments: AppointmentRepository;
  patients: PatientRepository;
  doctors: DoctorDirectory;
  clock: Clock;
  ids: IdGenerator;
  audit: AuditLog;
  uow: UnitOfWork;
}
