import { TimeSlot } from '../../../src/domain/scheduling/time-slot';
import { expectViolation, MONDAY_10H, slotAt } from '../../support/domain-builders';

describe('TimeSlot (BR-03 slot shape)', () => {
  it('computes the end from the duration', () => {
    const slot = slotAt(MONDAY_10H, 45);
    expect(slot.end.toISOString()).toBe('2026-11-16T09:45:00.000Z');
    expect(slot.durationMinutes).toBe(45);
  });

  it.each([0, 10, 20, 75, 30.5])('rejects a duration of %p minutes', (minutes) => {
    expectViolation(() => slotAt(MONDAY_10H, minutes), 'BR-03');
  });

  it('rejects a start that is not on a 15-minute boundary', () => {
    expectViolation(() => slotAt('2026-11-16T09:10:00Z'), 'BR-03');
  });

  it('rejects an invalid date', () => {
    expectViolation(() => TimeSlot.create(new Date('not a date'), 30), 'VALIDATION');
  });

  it('is not affected by later mutation of the input date', () => {
    const start = new Date(MONDAY_10H);
    const slot = TimeSlot.create(start, 30);
    start.setUTCFullYear(2000);
    expect(slot.start.toISOString()).toBe('2026-11-16T09:00:00.000Z');
  });

  describe('overlaps', () => {
    const base = slotAt('2026-11-16T09:00:00Z', 30);

    it('treats back-to-back slots as not overlapping', () => {
      expect(base.overlaps(slotAt('2026-11-16T09:30:00Z'))).toBe(false);
      expect(base.overlaps(slotAt('2026-11-16T08:30:00Z'))).toBe(false);
    });

    it('detects partial and full overlap in both directions', () => {
      expect(base.overlaps(slotAt('2026-11-16T09:15:00Z'))).toBe(true);
      expect(base.overlaps(slotAt('2026-11-16T08:45:00Z', 60))).toBe(true);
      expect(slotAt('2026-11-16T09:15:00Z', 15).overlaps(base)).toBe(true);
    });
  });
});
