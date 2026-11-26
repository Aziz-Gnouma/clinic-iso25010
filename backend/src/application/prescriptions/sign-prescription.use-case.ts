import { Actor } from '../shared/actor';
import { loadOwnPrescription, PrescriptionDeps } from './prescription.deps';
import { PrescriptionView, toPrescriptionView } from './prescription.view';

export class SignPrescriptionUseCase {
  constructor(private readonly deps: Pick<PrescriptionDeps, 'prescriptions' | 'clock' | 'audit' | 'uow'>) {}

  async execute(actor: Actor, command: { prescriptionId: string }): Promise<PrescriptionView> {
    const { prescriptions, clock, audit, uow } = this.deps;

    return uow.run(async () => {
      const prescription = await loadOwnPrescription(prescriptions, actor, command.prescriptionId);
      const now = clock.now();
      prescription.sign(now);
      await prescriptions.save(prescription);
      await audit.record({
        actorId: actor.userId,
        action: 'PRESCRIPTION_SIGNED',
        entityType: 'Prescription',
        entityId: prescription.id,
        at: now,
        details: { itemCount: prescription.items.length },
      });
      return toPrescriptionView(prescription);
    });
  }
}
