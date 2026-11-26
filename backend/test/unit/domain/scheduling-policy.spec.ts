import { AppointmentStatus } from '../../../src/domain/scheduling/appointment';
import { BookingRequest, SchedulingPolicy } from '../../../src/domain/scheduling/scheduling-policy';
import { anAppointment, expectViolation, MONDAY_10H, NOW, slotAt } from '../../support/domain-builders';

describe('SchedulingPolicy', () => {
  const policy = new SchedulingPolicy();

  const booking = (overrides: Partial<BookingRequest> = {}): BookingRequest => ({
    slot: slotAt(MONDAY_10H),
    now: NOW,
    doctorAgenda: [],
    patientAgenda: [],
    ...overrides,
  });

  it('accepts a valid slot when both agendas are free', () => {
    expect(() => policy.assertCanBook(booking())).not.toThrow();
  });

  describe('BR-03 future slot within opening hours (Mon-Sat 08:00-18:00 Tunis)', () => {
    it('rejects a slot in the past', () => {
      expectViolation(() => policy.assertCanBook(booking({ slot: slotAt('2026-11-10T09:00:00Z') })), 'BR-03');
    });

    it('rejects a slot starting exactly now', () => {
      expectViolation(() => policy.assertCanBook(booking({ slot: slotAt(NOW.toISOString()) })), 'BR-03');
    });

    it('rejects a slot before opening (07:30 local)', () => {
      expectViolation(() => policy.assertCanBook(booking({ slot: slotAt('2026-11-16T06:30:00Z') })), 'BR-03');
    });

    it('accepts the first slot of the day (08:00 local)', () => {
      expect(() => policy.assertCanBook(booking({ slot: slotAt('2026-11-16T07:00:00Z') }))).not.toThrow();
    });

    it('accepts a slot ending exactly at closing time', () => {
      expect(() => policy.assertCanBook(booking({ slot: slotAt('2026-11-16T16:30:00Z') }))).not.toThrow();
    });

    it('rejects a slot running past closing time', () => {
      expectViolation(() => policy.assertCanBook(booking({ slot: slotAt('2026-11-16T16:45:00Z') })), 'BR-03');
    });

    it('rejects a Sunday', () => {
      expectViolation(() => policy.assertCanBook(booking({ slot: slotAt('2026-11-15T09:00:00Z') })), 'BR-03');
    });
  });

  describe('BR-01 doctor double booking', () => {
    it('rejects an overlap with an active appointment of the doctor', () => {
      const existing = anAppointment({ patientId: 'someone-else', slot: slotAt('2026-11-16T09:15:00Z') });
      expectViolation(() => policy.assertCanBook(booking({ doctorAgenda: [existing] })), 'BR-01');
    });

    it.each([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW])(
      'ignores a %s appointment in the same slot',
      (status) => {
        const freed = anAppointment({ slot: slotAt(MONDAY_10H), status });
        expect(() => policy.assertCanBook(booking({ doctorAgenda: [freed] }))).not.toThrow();
      },
    );
  });

  describe('BR-02 patient double booking', () => {
    it('rejects an overlap with the patient appointment at another doctor', () => {
      const elsewhere = anAppointment({ doctorId: 'doc-2', slot: slotAt(MONDAY_10H) });
      expectViolation(() => policy.assertCanBook(booking({ patientAgenda: [elsewhere] })), 'BR-02');
    });
  });

  describe('BR-08 max 3 upcoming appointments per patient', () => {
    const upcoming = ['2026-11-17T09:00:00Z', '2026-11-18T09:00:00Z', '2026-11-19T09:00:00Z'].map((iso) =>
      anAppointment({ slot: slotAt(iso) }),
    );

    it('accepts a third upcoming appointment', () => {
      expect(() => policy.assertCanBook(booking({ patientAgenda: upcoming.slice(0, 2) }))).not.toThrow();
    });

    it('rejects a fourth upcoming appointment', () => {
      expectViolation(() => policy.assertCanBook(booking({ patientAgenda: upcoming })), 'BR-08');
    });

    it('does not count cancelled appointments toward the quota', () => {
      const withCancelled = [
        ...upcoming.slice(0, 2),
        anAppointment({ slot: slotAt('2026-11-20T09:00:00Z'), status: AppointmentStatus.CANCELLED }),
      ];
      expect(() => policy.assertCanBook(booking({ patientAgenda: withCancelled }))).not.toThrow();
    });
  });
});
