import { Module, Provider } from '@nestjs/common';
import { ApplicationDeps } from '../application/application-deps';
import { AddConsultationNoteUseCase } from '../application/appointments/add-consultation-note.use-case';
import { AdvanceAppointmentUseCase } from '../application/appointments/advance-appointment.use-case';
import { BookAppointmentUseCase } from '../application/appointments/book-appointment.use-case';
import { CancelAppointmentUseCase } from '../application/appointments/cancel-appointment.use-case';
import { LoginUseCase } from '../application/auth/login.use-case';
import { RegisterPatientUseCase } from '../application/patients/register-patient.use-case';
import { UpdatePatientContactUseCase } from '../application/patients/update-patient-contact.use-case';
import { AUDIT_LOG } from '../application/ports/audit-log';
import { CLOCK } from '../application/ports/clock';
import { DOCTOR_DIRECTORY, MEDICATION_CATALOG } from '../application/ports/directories';
import { ID_GENERATOR } from '../application/ports/id-generator';
import { PASSWORD_HASHER, TOKEN_ISSUER } from '../application/ports/security';
import { UNIT_OF_WORK } from '../application/ports/unit-of-work';
import { AddPrescriptionItemUseCase } from '../application/prescriptions/add-prescription-item.use-case';
import { ChangePrescriptionStatusUseCase } from '../application/prescriptions/change-prescription-status.use-case';
import { DraftPrescriptionUseCase } from '../application/prescriptions/draft-prescription.use-case';
import { RemovePrescriptionItemUseCase } from '../application/prescriptions/remove-prescription-item.use-case';
import { SignPrescriptionUseCase } from '../application/prescriptions/sign-prescription.use-case';
import { GetMedicalRecordUseCase } from '../application/records/get-medical-record.use-case';
import { MEDICAL_RECORD_READER } from '../application/records/medical-record';
import { USER_ACCOUNT_REPOSITORY } from '../domain/identity/user-account.repository';
import { PATIENT_REPOSITORY } from '../domain/patient/patient.repository';
import { PRESCRIPTION_REPOSITORY } from '../domain/prescription/prescription.repository';
import { APPOINTMENT_REPOSITORY } from '../domain/scheduling/appointment.repository';
import { CONSULTATION_NOTE_REPOSITORY } from '../domain/scheduling/consultation-note.repository';

/** Which DI token provides each dependency. The compiler checks every key is mapped. */
const TOKENS: Readonly<Record<keyof ApplicationDeps, symbol>> = {
  appointments: APPOINTMENT_REPOSITORY,
  patients: PATIENT_REPOSITORY,
  prescriptions: PRESCRIPTION_REPOSITORY,
  notes: CONSULTATION_NOTE_REPOSITORY,
  users: USER_ACCOUNT_REPOSITORY,
  doctors: DOCTOR_DIRECTORY,
  medications: MEDICATION_CATALOG,
  records: MEDICAL_RECORD_READER,
  clock: CLOCK,
  ids: ID_GENERATOR,
  audit: AUDIT_LOG,
  uow: UNIT_OF_WORK,
  hasher: PASSWORD_HASHER,
  tokens: TOKEN_ISSUER,
};

const APPLICATION_DEPS = Symbol('ApplicationDeps');

const DEP_ENTRIES = Object.entries(TOKENS) as Array<[keyof ApplicationDeps, symbol]>;

/**
 * Tokens are declared in `inject` (not resolved lazily) so Nest instantiates every adapter
 * before building the deps object; values arrive in the same order as DEP_ENTRIES.
 */
const depsProvider: Provider = {
  provide: APPLICATION_DEPS,
  inject: DEP_ENTRIES.map(([, token]) => token),
  useFactory: (...instances: unknown[]): ApplicationDeps =>
    Object.fromEntries(DEP_ENTRIES.map(([key], i) => [key, instances.at(i)])) as unknown as ApplicationDeps,
};

const USE_CASES = [
  LoginUseCase,
  RegisterPatientUseCase,
  UpdatePatientContactUseCase,
  GetMedicalRecordUseCase,
  BookAppointmentUseCase,
  CancelAppointmentUseCase,
  AdvanceAppointmentUseCase,
  AddConsultationNoteUseCase,
  DraftPrescriptionUseCase,
  AddPrescriptionItemUseCase,
  RemovePrescriptionItemUseCase,
  SignPrescriptionUseCase,
  ChangePrescriptionStatusUseCase,
];

/**
 * Composition root: the use cases are framework-free classes; this is the only place
 * where they meet the NestJS container.
 */
@Module({
  providers: [
    depsProvider,
    ...USE_CASES.map((UseCase) => ({
      provide: UseCase,
      inject: [APPLICATION_DEPS],
      useFactory: (deps: ApplicationDeps) => new UseCase(deps),
    })),
  ],
  exports: USE_CASES,
})
export class UseCasesModule {}
