import { PrescriptionStatus } from '../../domain/prescription/prescription';
import { Role } from '../../domain/shared/role';
import { AuditLog } from '../ports/audit-log';
import { Clock } from '../ports/clock';
import { ForbiddenError, NotFoundError } from '../shared/application-error';
import { Actor, assertPatientOwnership, assertRole } from '../shared/actor';
import { MedicalRecordReader, MedicalRecordView } from './medical-record';

const VISIBLE_TO_PATIENT: ReadonlySet<PrescriptionStatus> = new Set([
  PrescriptionStatus.SIGNED,
  PrescriptionStatus.DISPENSED,
]);

/**
 * SEC-02 (least privilege on health data): only the patient themself and doctors with a
 * care relationship can read a medical record. Receptionists and admins cannot.
 * Every read is audited.
 */
export class GetMedicalRecordUseCase {
  constructor(private readonly deps: { records: MedicalRecordReader; clock: Clock; audit: AuditLog }) {}

  async execute(actor: Actor, patientId: string): Promise<MedicalRecordView> {
    assertRole(actor, [Role.DOCTOR, Role.PATIENT]);
    assertPatientOwnership(actor, patientId);
    if (actor.role === Role.DOCTOR && !(await this.deps.records.hasCareRelationship(actor.doctorId ?? '', patientId))) {
      throw new ForbiddenError('No care relationship with this patient');
    }

    const record = await this.deps.records.read(patientId);
    if (!record) throw new NotFoundError('Patient', patientId);

    await this.deps.audit.record({
      actorId: actor.userId,
      action: 'MEDICAL_RECORD_VIEWED',
      entityType: 'Patient',
      entityId: patientId,
      at: this.deps.clock.now(),
    });
    return actor.role === Role.PATIENT ? hideDrafts(record) : record;
  }
}

function hideDrafts(record: MedicalRecordView): MedicalRecordView {
  return { ...record, prescriptions: record.prescriptions.filter((p) => VISIBLE_TO_PATIENT.has(p.status)) };
}
