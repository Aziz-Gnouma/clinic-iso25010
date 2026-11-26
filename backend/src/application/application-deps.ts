import { UserAccountRepository } from '../domain/identity/user-account.repository';
import { PatientRepository } from '../domain/patient/patient.repository';
import { PrescriptionRepository } from '../domain/prescription/prescription.repository';
import { AppointmentRepository } from '../domain/scheduling/appointment.repository';
import { ConsultationNoteRepository } from '../domain/scheduling/consultation-note.repository';
import { AuditLog } from './ports/audit-log';
import { Clock } from './ports/clock';
import { DoctorDirectory, MedicationCatalog } from './ports/directories';
import { IdGenerator } from './ports/id-generator';
import { PasswordHasher, TokenIssuer } from './ports/security';
import { UnitOfWork } from './ports/unit-of-work';
import { MedicalRecordReader } from './records/medical-record';

/** Every port the use cases may need. Each use case declares (and receives) only a subset. */
export interface ApplicationDeps {
  appointments: AppointmentRepository;
  patients: PatientRepository;
  prescriptions: PrescriptionRepository;
  notes: ConsultationNoteRepository;
  users: UserAccountRepository;
  doctors: DoctorDirectory;
  medications: MedicationCatalog;
  records: MedicalRecordReader;
  clock: Clock;
  ids: IdGenerator;
  audit: AuditLog;
  uow: UnitOfWork;
  hasher: PasswordHasher;
  tokens: TokenIssuer;
}
