import { BusinessRuleViolation } from '../shared/domain-error';
import { Appointment } from './appointment';
import { TimeSlot } from './time-slot';

export interface ClinicHours {
  /** Offset of the clinic's local time from UTC (Africa/Tunis = +60, no DST). */
  utcOffsetMinutes: number;
  openingMinute: number;
  closingMinute: number;
  /** 0 = Sunday ... 6 = Saturday, in clinic local time. */
  workingDays: readonly number[];
}

export const DEFAULT_CLINIC_HOURS: ClinicHours = {
  utcOffsetMinutes: 60,
  openingMinute: 8 * 60,
  closingMinute: 18 * 60,
  workingDays: [1, 2, 3, 4, 5, 6],
};

export const MAX_UPCOMING_APPOINTMENTS_PER_PATIENT = 3;

export interface BookingRequest {
  slot: TimeSlot;
  now: Date;
  /** Doctor's appointments around the slot (any status; inactive ones are ignored). */
  doctorAgenda: readonly Appointment[];
  /** All of the patient's appointments from `now` onwards (any status). */
  patientAgenda: readonly Appointment[];
}

/** Domain service holding the agenda-level booking rules: BR-01, BR-02, BR-03, BR-08. */
export class SchedulingPolicy {
  constructor(private readonly hours: ClinicHours = DEFAULT_CLINIC_HOURS) {}

  assertCanBook({ slot, now, doctorAgenda, patientAgenda }: BookingRequest): void {
    if (slot.start.getTime() <= now.getTime()) {
      throw new BusinessRuleViolation('BR-03', 'Appointment must be in the future');
    }
    this.assertWithinOpeningHours(slot);

    if (doctorAgenda.some((a) => a.isActive() && a.slot.overlaps(slot))) {
      throw new BusinessRuleViolation('BR-01', 'Doctor already has an appointment in this slot');
    }
    if (patientAgenda.some((a) => a.isActive() && a.slot.overlaps(slot))) {
      throw new BusinessRuleViolation('BR-02', 'Patient already has an appointment in this slot');
    }
    const upcoming = patientAgenda.filter((a) => a.isActive() && a.slot.start.getTime() > now.getTime()).length;
    if (upcoming >= MAX_UPCOMING_APPOINTMENTS_PER_PATIENT) {
      throw new BusinessRuleViolation(
        'BR-08',
        `A patient cannot have more than ${MAX_UPCOMING_APPOINTMENTS_PER_PATIENT} upcoming appointments`,
      );
    }
  }

  assertWithinOpeningHours(slot: TimeSlot): void {
    const localStart = new Date(slot.start.getTime() + this.hours.utcOffsetMinutes * 60_000);
    const startMinute = localStart.getUTCHours() * 60 + localStart.getUTCMinutes();
    const endMinute = startMinute + slot.durationMinutes;
    const open =
      this.hours.workingDays.includes(localStart.getUTCDay()) &&
      startMinute >= this.hours.openingMinute &&
      endMinute <= this.hours.closingMinute;
    if (!open) {
      throw new BusinessRuleViolation('BR-03', 'Slot is outside clinic opening hours');
    }
  }
}
