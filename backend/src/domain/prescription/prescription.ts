import { BusinessRuleViolation, ValidationError } from '../shared/domain-error';
import { assertTransition, TransitionTable } from '../shared/state-machine';
import { Appointment, AppointmentStatus } from '../scheduling/appointment';

export enum PrescriptionStatus {
  DRAFT = 'DRAFT',
  SIGNED = 'SIGNED',
  DISPENSED = 'DISPENSED',
  CANCELLED = 'CANCELLED',
}

const P = PrescriptionStatus;

export const PRESCRIPTION_TRANSITIONS: TransitionTable<PrescriptionStatus> = {
  [P.DRAFT]: [P.SIGNED, P.CANCELLED],
  [P.SIGNED]: [P.DISPENSED, P.CANCELLED],
  [P.DISPENSED]: [],
  [P.CANCELLED]: [],
};

export const MAX_PRESCRIPTION_ITEMS = 10;

export interface PrescriptionItem {
  medicationId: string;
  dosage: string;
  quantity: number;
  durationDays: number;
}

export interface PrescriptionProps {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  status: PrescriptionStatus;
  items: PrescriptionItem[];
  signedAt: Date | null;
}

export class Prescription {
  private constructor(private props: PrescriptionProps) {}

  /** BR-05: only for a COMPLETED appointment, written by that appointment's doctor. */
  static draftFor(appointment: Appointment, doctorId: string, id: string): Prescription {
    if (appointment.status !== AppointmentStatus.COMPLETED) {
      throw new BusinessRuleViolation('BR-05', 'A prescription requires a completed appointment');
    }
    if (appointment.doctorId !== doctorId) {
      throw new BusinessRuleViolation('BR-05', "Only the appointment's doctor can write this prescription");
    }
    return new Prescription({
      id,
      appointmentId: appointment.id,
      patientId: appointment.patientId,
      doctorId,
      status: P.DRAFT,
      items: [],
      signedAt: null,
    });
  }

  static restore(props: PrescriptionProps): Prescription {
    return new Prescription({ ...props, items: props.items.map((i) => ({ ...i })) });
  }

  get id(): string { return this.props.id; }
  get appointmentId(): string { return this.props.appointmentId; }
  get patientId(): string { return this.props.patientId; }
  get doctorId(): string { return this.props.doctorId; }
  get status(): PrescriptionStatus { return this.props.status; }
  get signedAt(): Date | null { return this.props.signedAt; }
  get items(): readonly PrescriptionItem[] { return this.props.items.map((i) => ({ ...i })); }

  /** BR-06: editable in DRAFT only, max 10 lines, positive quantities, no duplicate medication. */
  addItem(item: PrescriptionItem): void {
    this.assertEditable();
    validateItem(item);
    if (this.props.items.some((i) => i.medicationId === item.medicationId)) {
      throw new BusinessRuleViolation('BR-06', 'Medication already present on this prescription');
    }
    if (this.props.items.length >= MAX_PRESCRIPTION_ITEMS) {
      throw new BusinessRuleViolation('BR-06', `A prescription holds at most ${MAX_PRESCRIPTION_ITEMS} items`);
    }
    this.props.items.push({ ...item, dosage: item.dosage.trim() });
  }

  removeItem(medicationId: string): void {
    this.assertEditable();
    this.props.items = this.props.items.filter((i) => i.medicationId !== medicationId);
  }

  sign(now: Date): void {
    if (this.props.items.length === 0) {
      throw new BusinessRuleViolation('BR-06', 'Cannot sign an empty prescription');
    }
    this.transitionTo(P.SIGNED);
    this.props.signedAt = new Date(now.getTime());
  }

  dispense(): void {
    this.transitionTo(P.DISPENSED);
  }

  cancel(): void {
    this.transitionTo(P.CANCELLED);
  }

  toSnapshot(): Readonly<PrescriptionProps> {
    return { ...this.props, items: this.items.slice() };
  }

  private assertEditable(): void {
    if (this.props.status !== P.DRAFT) {
      throw new BusinessRuleViolation('BR-06', 'Only draft prescriptions can be modified');
    }
  }

  private transitionTo(target: PrescriptionStatus): void {
    assertTransition('Prescription', PRESCRIPTION_TRANSITIONS, this.props.status, target);
    this.props.status = target;
  }
}

const MAX_TREATMENT_DAYS = 365;
const MAX_DOSAGE_LENGTH = 200;

function validateItem(item: PrescriptionItem): void {
  if (!isPositiveInteger(item.quantity)) {
    throw new BusinessRuleViolation('BR-06', 'Quantity must be a positive integer');
  }
  if (!isPositiveInteger(item.durationDays) || item.durationDays > MAX_TREATMENT_DAYS) {
    throw new ValidationError(`Duration must be 1-${MAX_TREATMENT_DAYS} days`);
  }
  if (!hasLengthBetween(item.dosage, 1, MAX_DOSAGE_LENGTH)) {
    throw new ValidationError(`Dosage must be 1-${MAX_DOSAGE_LENGTH} characters`);
  }
  if (!hasLengthBetween(item.medicationId, 1, Infinity)) {
    throw new ValidationError('Medication is required');
  }
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function hasLengthBetween(value: string, min: number, max: number): boolean {
  const length = value.trim().length;
  return length >= min && length <= max;
}
