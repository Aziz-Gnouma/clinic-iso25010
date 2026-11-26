import {
  Appointment,
  APPOINTMENT_TRANSITIONS,
  AppointmentStatus as S,
} from '../../../src/domain/scheduling/appointment';
import { Role } from '../../../src/domain/shared/role';
import { anAppointment, expectViolation, MONDAY_10H, slotAt } from '../../support/domain-builders';

describe('Appointment', () => {
  describe('request', () => {
    it('starts in REQUESTED with a trimmed reason', () => {
      const apt = Appointment.request({
        id: 'a1',
        patientId: 'p1',
        doctorId: 'd1',
        slot: slotAt(MONDAY_10H),
        reason: '  Fever  ',
      });
      expect(apt.status).toBe(S.REQUESTED);
      expect(apt.reason).toBe('Fever');
      expect(apt.isActive()).toBe(true);
    });

    it.each(['', '   ', 'x'.repeat(501)])('rejects an invalid reason', (reason) => {
      expectViolation(
        () => Appointment.request({ id: 'a1', patientId: 'p1', doctorId: 'd1', slot: slotAt(MONDAY_10H), reason }),
        'VALIDATION',
      );
    });
  });

  describe('workflow', () => {
    it('follows the happy path REQUESTED → CONFIRMED → CHECKED_IN → COMPLETED', () => {
      const apt = anAppointment({ status: S.REQUESTED });
      apt.confirm();
      apt.checkIn();
      apt.complete();
      expect(apt.status).toBe(S.COMPLETED);
      expect(apt.isActive()).toBe(false);
    });

    it('rejects skipping steps', () => {
      expectViolation(() => anAppointment({ status: S.REQUESTED }).complete(), 'STATE_TRANSITION');
      expectViolation(() => anAppointment({ status: S.REQUESTED }).checkIn(), 'STATE_TRANSITION');
    });

    it.each([S.COMPLETED, S.CANCELLED, S.NO_SHOW])('treats %s as terminal', (status) => {
      expect(APPOINTMENT_TRANSITIONS[status]).toHaveLength(0);
      expectViolation(() => anAppointment({ status }).confirm(), 'STATE_TRANSITION');
    });

    it('exposes allowed transitions', () => {
      const apt = anAppointment({ status: S.CONFIRMED });
      expect(apt.canTransitionTo(S.CHECKED_IN)).toBe(true);
      expect(apt.canTransitionTo(S.COMPLETED)).toBe(false);
    });
  });

  describe('cancel (BR-04)', () => {
    const start = new Date(MONDAY_10H).getTime();
    const hoursBefore = (h: number) => new Date(start - h * 3_600_000);

    it('lets a patient cancel exactly 24h before', () => {
      const apt = anAppointment();
      apt.cancel(Role.PATIENT, 'Travelling', hoursBefore(24));
      expect(apt.status).toBe(S.CANCELLED);
      expect(apt.cancellationReason).toBe('Travelling');
    });

    it('refuses a patient cancellation with less than 24h notice', () => {
      expectViolation(() => anAppointment().cancel(Role.PATIENT, 'Late', hoursBefore(23)), 'BR-04');
    });

    it.each([Role.RECEPTIONIST, Role.DOCTOR, Role.ADMIN])('lets %s cancel at short notice', (role) => {
      const apt = anAppointment();
      apt.cancel(role, 'Doctor unavailable', hoursBefore(1));
      expect(apt.status).toBe(S.CANCELLED);
    });

    it('requires a reason', () => {
      expectViolation(() => anAppointment().cancel(Role.ADMIN, ' ', hoursBefore(48)), 'VALIDATION');
    });

    it('cannot cancel a checked-in appointment', () => {
      expectViolation(
        () => anAppointment({ status: S.CHECKED_IN }).cancel(Role.ADMIN, 'Oops', hoursBefore(48)),
        'STATE_TRANSITION',
      );
    });
  });

  describe('markNoShow (BR-09)', () => {
    it('refuses before the end of the slot', () => {
      const apt = anAppointment({ slot: slotAt(MONDAY_10H, 30) });
      expectViolation(() => apt.markNoShow(new Date('2026-11-16T09:29:00Z')), 'BR-09');
    });

    it('accepts once the slot has ended', () => {
      const apt = anAppointment({ slot: slotAt(MONDAY_10H, 30) });
      apt.markNoShow(new Date('2026-11-16T09:30:00Z'));
      expect(apt.status).toBe(S.NO_SHOW);
    });
  });

  it('returns a snapshot that cannot mutate the entity', () => {
    const apt = anAppointment();
    const snapshot = apt.toSnapshot() as { status: S };
    snapshot.status = S.COMPLETED;
    expect(apt.status).toBe(S.CONFIRMED);
  });
});
