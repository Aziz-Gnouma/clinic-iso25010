import { PrescriptionItem } from '../../domain/prescription/prescription';
import { NotFoundError } from '../shared/application-error';
import { Actor } from '../shared/actor';
import { loadOwnPrescription, PrescriptionDeps } from './prescription.deps';
import { PrescriptionView, toPrescriptionView } from './prescription.view';

export interface AddPrescriptionItemCommand {
  prescriptionId: string;
  item: PrescriptionItem;
}

export class AddPrescriptionItemUseCase {
  constructor(private readonly deps: Pick<PrescriptionDeps, 'prescriptions' | 'medications' | 'uow'>) {}

  async execute(actor: Actor, command: AddPrescriptionItemCommand): Promise<PrescriptionView> {
    const { prescriptions, medications, uow } = this.deps;

    return uow.run(async () => {
      const prescription = await loadOwnPrescription(prescriptions, actor, command.prescriptionId);
      if (!(await medications.exists(command.item.medicationId))) {
        throw new NotFoundError('Medication', command.item.medicationId);
      }
      prescription.addItem(command.item); // BR-06
      await prescriptions.save(prescription);
      return toPrescriptionView(prescription);
    });
  }
}
