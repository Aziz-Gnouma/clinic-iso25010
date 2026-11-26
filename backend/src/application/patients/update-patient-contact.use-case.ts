import { PatientRepository } from '../../domain/patient/patient.repository';
import { BusinessRuleViolation } from '../../domain/shared/domain-error';
import { Role } from '../../domain/shared/role';
import { AuditLog } from '../ports/audit-log';
import { Clock } from '../ports/clock';
import { UnitOfWork } from '../ports/unit-of-work';
import { Actor, assertPatientOwnership, assertRole, findOrFail } from '../shared/actor';

export interface UpdatePatientContactCommand {
  patientId: string;
  email: string;
  phone: string;
}

export class UpdatePatientContactUseCase {
  constructor(
    private readonly deps: { patients: PatientRepository; clock: Clock; audit: AuditLog; uow: UnitOfWork },
  ) {}

  async execute(actor: Actor, command: UpdatePatientContactCommand): Promise<void> {
    assertRole(actor, [Role.RECEPTIONIST, Role.ADMIN, Role.PATIENT]);
    assertPatientOwnership(actor, command.patientId);
    const { patients, clock, audit, uow } = this.deps;

    await uow.run(async () => {
      const patient = await findOrFail(patients.findById(command.patientId), 'Patient', command.patientId);
      const now = clock.now();
      patient.updateContact({ email: command.email, phone: command.phone }, now);

      const sameEmail = await patients.findByEmail(patient.email);
      if (sameEmail && sameEmail.id !== patient.id) {
        throw new BusinessRuleViolation('BR-07', 'A patient with this email already exists');
      }
      await patients.save(patient);
      await audit.record({ actorId: actor.userId, action: 'PATIENT_UPDATED', entityType: 'Patient', entityId: patient.id, at: now });
    });
  }
}
