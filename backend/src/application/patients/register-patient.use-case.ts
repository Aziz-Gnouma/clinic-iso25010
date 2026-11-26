import { Patient, PatientProps } from '../../domain/patient/patient';
import { PatientRepository } from '../../domain/patient/patient.repository';
import { BusinessRuleViolation } from '../../domain/shared/domain-error';
import { Role } from '../../domain/shared/role';
import { AuditLog } from '../ports/audit-log';
import { Clock } from '../ports/clock';
import { IdGenerator } from '../ports/id-generator';
import { UnitOfWork } from '../ports/unit-of-work';
import { Actor, assertRole } from '../shared/actor';

export type RegisterPatientCommand = Omit<PatientProps, 'id' | 'userId'>;

export interface RegisterPatientDeps {
  patients: PatientRepository;
  clock: Clock;
  ids: IdGenerator;
  audit: AuditLog;
  uow: UnitOfWork;
}

export class RegisterPatientUseCase {
  constructor(private readonly deps: RegisterPatientDeps) {}

  async execute(actor: Actor, command: RegisterPatientCommand): Promise<Patient> {
    assertRole(actor, [Role.RECEPTIONIST, Role.ADMIN]);
    const { patients, clock, ids, audit, uow } = this.deps;
    const now = clock.now();
    const patient = Patient.register({ ...command, id: ids.next(), userId: null }, now);

    return uow.run(async () => {
      await this.assertUnique(patient);
      await patients.save(patient);
      await audit.record({
        actorId: actor.userId,
        action: 'PATIENT_REGISTERED',
        entityType: 'Patient',
        entityId: patient.id,
        at: now,
      });
      return patient;
    });
  }

  /** BR-07. The DB UNIQUE constraints remain the last line of defence against races. */
  private async assertUnique(patient: Patient): Promise<void> {
    if (await this.deps.patients.findByNationalId(patient.nationalId)) {
      throw new BusinessRuleViolation('BR-07', 'A patient with this national ID already exists');
    }
    if (await this.deps.patients.findByEmail(patient.email)) {
      throw new BusinessRuleViolation('BR-07', 'A patient with this email already exists');
    }
  }
}
