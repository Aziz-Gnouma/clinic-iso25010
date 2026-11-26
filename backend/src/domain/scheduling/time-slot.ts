import { BusinessRuleViolation, ValidationError } from '../shared/domain-error';

export const SLOT_GRANULARITY_MINUTES = 15;
export const MIN_DURATION_MINUTES = 15;
export const MAX_DURATION_MINUTES = 60;
const MINUTE_MS = 60_000;

/** Immutable half-open interval [start, end). BR-03 (shape of a slot). */
export class TimeSlot {
  private constructor(
    public readonly start: Date,
    public readonly end: Date,
  ) {}

  static create(start: Date, durationMinutes: number): TimeSlot {
    if (Number.isNaN(start.getTime())) {
      throw new ValidationError('Slot start is not a valid date');
    }
    if (!isValidDuration(durationMinutes)) {
      throw new BusinessRuleViolation(
        'BR-03',
        `Duration must be ${MIN_DURATION_MINUTES}-${MAX_DURATION_MINUTES} minutes in steps of ${SLOT_GRANULARITY_MINUTES}`,
      );
    }
    if (!isAlignedOnGranularity(start)) {
      throw new BusinessRuleViolation('BR-03', `Slot must start on a ${SLOT_GRANULARITY_MINUTES}-minute boundary`);
    }
    return new TimeSlot(new Date(start.getTime()), new Date(start.getTime() + durationMinutes * MINUTE_MS));
  }

  /** Rehydrates a slot read from storage (already validated when it was created). */
  static fromStored(start: Date, end: Date): TimeSlot {
    if (!(end.getTime() > start.getTime())) throw new ValidationError('Stored slot has an invalid range');
    return new TimeSlot(new Date(start.getTime()), new Date(end.getTime()));
  }

  get durationMinutes(): number {
    return (this.end.getTime() - this.start.getTime()) / MINUTE_MS;
  }

  overlaps(other: TimeSlot): boolean {
    return this.start.getTime() < other.end.getTime() && other.start.getTime() < this.end.getTime();
  }
}

function isValidDuration(minutes: number): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= MIN_DURATION_MINUTES &&
    minutes <= MAX_DURATION_MINUTES &&
    minutes % SLOT_GRANULARITY_MINUTES === 0
  );
}

function isAlignedOnGranularity(start: Date): boolean {
  return (
    start.getUTCMinutes() % SLOT_GRANULARITY_MINUTES === 0 &&
    start.getUTCSeconds() === 0 &&
    start.getUTCMilliseconds() === 0
  );
}
