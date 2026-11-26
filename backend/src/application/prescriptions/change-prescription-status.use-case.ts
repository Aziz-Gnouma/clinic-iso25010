import { Role } from '../../domain/shared/role';
import { ForbiddenError } from '../shared/application-error';
import { Actor, assertRole, findOrFail } from '../shared/actor';
import { PrescriptionDeps } from './prescription.deps';
import { PrescriptionView, toPrescriptionView } from './prescription.view';

export type PrescriptionAction = 'dispense' | 'cancel';

/** Dispensing is done at the front desk; cancelling (revoking) only by the prescribing doctor. */
export class ChangePrescriptionStatusUseCase {
  constructor(private readonly deps: Pick<PrescriptionDeps, 'prescriptions' | 'clock' | 'audit' | 'uow'>) {}

  async execute(actor: Actor, command: { prescriptionId: string; action: PrescriptionAction }): Promise<PrescriptionView> {
    assertRole(actor, command.action === 'dispense' ? [Role.RECEPTIONIST, Role.ADMIN] : [Role.DOCTOR]);
    const { prescriptions, clock, audit, uow } = this.deps;

    return uow.run(async () => {
      const rx = await findOrFail(prescriptions.findById(command.prescriptionId), 'Prescription', command.prescriptionId);
      if (command.action === 'cancel' && rx.doctorId !== actor.doctorId) {
        throw new ForbiddenError('Only the prescribing doctor can cancel this prescription');
      }
      if (command.action === 'dispense') rx.dispense();
      else rx.cancel();

      await prescriptions.save(rx);
      await audit.record({
        actorId: actor.userId,
        action: command.action === 'dispense' ? 'PRESCRIPTION_DISPENSED' : 'PRESCRIPTION_CANCELLED',
        entityType: 'Prescription',
        entityId: rx.id,
        at: clock.now(),
      });
      return toPrescriptionView(rx);
    });
  }
}
