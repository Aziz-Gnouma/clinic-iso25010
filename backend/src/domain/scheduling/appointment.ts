import { BusinessRuleViolation, ValidationError } from '../shared/domain-error';
import { Role } from '../shared/role';
import { assertTransition, canTransition, TransitionTable } from '../shared/state-machine';
import { TimeSlot } from './time-slot';

export enum AppointmentStatus {
  REQUESTED = 'REQUESTED',
  CONFIRMED = 'CONFIRMED',
  CHECKED_IN = 'CHECKED_IN',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
}

const S = AppointmentStatus;

export const APPOINTMENT_TRANSITIONS: TransitionTable<AppointmentStatus> = {
  [S.REQUESTED]: [S.CONFIRMED, S.CANCELLED],
  [S.CONFIRMED]: [S.CHECKED_IN, S.CANCELLED, S.NO_SHOW],
  [S.CHECKED_IN]: [S.COMPLETED],
  [S.COMPLETED]: [],
  [S.CANCELLED]: [],
  [S.NO_SHOW]: [],
};

const ACTIVE_STATUSES: ReadonlySet<AppointmentStatus> = new Set([S.REQUESTED, S.CONFIRMED, S.CHECKED_IN]);

export const PATIENT_CANCELLATION_NOTICE_HOURS = 24;
const MAX_TEXT_LENGTH = 500;
const HOUR_MS = 3_600_000;

export interface AppointmentProps {
  id: string;
  patientId: string;
  doctorId: string;
  slot: TimeSlot;
  reason: string;
  status: AppointmentStatus;
  cancellationReason: string | null;
}

export type NewAppointment = Pick<AppointmentProps, 'id' | 'patientId' | 'doctorId' | 'slot' | 'reason'>;

export class Appointment {
  private constructor(private props: AppointmentProps) {}

  /** Creates a new request. Agenda-level rules (BR-01/02/03/08) are checked by SchedulingPolicy beforehand. */
  static request(input: NewAppointment): Appointment {
    return new Appointment({
      ...input,
      reason: requireText(input.reason, 'Reason'),
      status: S.REQUESTED,
      cancellationReason: null,
    });
  }

  /** Rehydrates from persistence: no rule checks, the data was valid when stored. */
  static restore(props: AppointmentProps): Appointment {
    return new Appointment({ ...props });
  }

  get id(): string { return this.props.id; }
  get patientId(): string { return this.props.patientId; }
  get doctorId(): string { return this.props.doctorId; }
  get slot(): TimeSlot { return this.props.slot; }
  get reason(): string { return this.props.reason; }
  get status(): AppointmentStatus { return this.props.status; }
  get cancellationReason(): string | null { return this.props.cancellationReason; }

  isActive(): boolean {
    return ACTIVE_STATUSES.has(this.props.status);
  }

  canTransitionTo(target: AppointmentStatus): boolean {
    return canTransition(APPOINTMENT_TRANSITIONS, this.props.status, target);
  }

  confirm(): void {
    this.transitionTo(S.CONFIRMED);
  }

  checkIn(): void {
    this.transitionTo(S.CHECKED_IN);
  }

  complete(): void {
    this.transitionTo(S.COMPLETED);
  }

  /** BR-04: patients need 24h notice; staff may cancel at any time. */
  cancel(by: Role, reason: string, now: Date): void {
    const cleanReason = requireText(reason, 'Cancellation reason');
    const noticeMs = this.props.slot.start.getTime() - now.getTime();
    if (by === Role.PATIENT && noticeMs < PATIENT_CANCELLATION_NOTICE_HOURS * HOUR_MS) {
      throw new BusinessRuleViolation(
        'BR-04',
        `Patients must cancel at least ${PATIENT_CANCELLATION_NOTICE_HOURS}h before the appointment`,
      );
    }
    this.transitionTo(S.CANCELLED);
    this.props.cancellationReason = cleanReason;
  }

  /** BR-09: a no-show can only be declared once the slot is over. */
  markNoShow(now: Date): void {
    if (now.getTime() < this.props.slot.end.getTime()) {
      throw new BusinessRuleViolation('BR-09', 'No-show can only be declared after the slot has ended');
    }
    this.transitionTo(S.NO_SHOW);
  }

  toSnapshot(): Readonly<AppointmentProps> {
    return { ...this.props };
  }

  private transitionTo(target: AppointmentStatus): void {
    assertTransition('Appointment', APPOINTMENT_TRANSITIONS, this.props.status, target);
    this.props.status = target;
  }
}

function requireText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_TEXT_LENGTH) {
    throw new ValidationError(`${field} must be 1-${MAX_TEXT_LENGTH} characters`);
  }
  return trimmed;
}
