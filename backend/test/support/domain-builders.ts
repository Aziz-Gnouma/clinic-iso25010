import { DomainError } from '../../src/domain/shared/domain-error';
import { Appointment, AppointmentProps, AppointmentStatus } from '../../src/domain/scheduling/appointment';
import { TimeSlot } from '../../src/domain/scheduling/time-slot';

/** Wednesday 11 Nov 2026, 11:00 Tunis time. Every test uses this fixed "now". */
export const NOW = new Date('2026-11-11T10:00:00Z');

/** Monday 16 Nov 2026 at 10:00 Tunis time (09:00 UTC). */
export const MONDAY_10H = '2026-11-16T09:00:00Z';

export const slotAt = (isoUtc: string, minutes = 30): TimeSlot => TimeSlot.create(new Date(isoUtc), minutes);

let sequence = 0;

export function anAppointment(overrides: Partial<AppointmentProps> = {}): Appointment {
  sequence += 1;
  return Appointment.restore({
    id: `apt-${sequence}`,
    patientId: 'pat-1',
    doctorId: 'doc-1',
    slot: slotAt(MONDAY_10H),
    reason: 'Routine check-up',
    status: AppointmentStatus.CONFIRMED,
    cancellationReason: null,
    ...overrides,
  });
}

/** Asserts that `action` throws a DomainError carrying the given rule code. */
export function expectViolation(action: () => unknown, code: string): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(DomainError);
  expect((caught as DomainError).code).toBe(code);
}
