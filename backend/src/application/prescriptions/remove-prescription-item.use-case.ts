import { Actor } from '../shared/actor';
import { loadOwnPrescription, PrescriptionDeps } from './prescription.deps';
import { PrescriptionView, toPrescriptionView } from './prescription.view';

export class RemovePrescriptionItemUseCase {
  constructor(private readonly deps: Pick<PrescriptionDeps, 'prescriptions' | 'uow'>) {}

  async execute(actor: Actor, command: { prescriptionId: string; medicationId: string }): Promise<PrescriptionView> {
    return this.deps.uow.run(async () => {
      const prescription = await loadOwnPrescription(this.deps.prescriptions, actor, command.prescriptionId);
      prescription.removeItem(command.medicationId); // BR-06: draft only
      await this.deps.prescriptions.save(prescription);
      return toPrescriptionView(prescription);
    });
  }
}
