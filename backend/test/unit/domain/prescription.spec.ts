import { AppointmentStatus } from '../../../src/domain/scheduling/appointment';
import {
  MAX_PRESCRIPTION_ITEMS,
  Prescription,
  PrescriptionItem,
  PrescriptionStatus as P,
} from '../../../src/domain/prescription/prescription';
import { anAppointment, expectViolation, NOW } from '../../support/domain-builders';

const item = (overrides: Partial<PrescriptionItem> = {}): PrescriptionItem => ({
  medicationId: 'med-paracetamol',
  dosage: '1 tablet x3/day',
  quantity: 2,
  durationDays: 5,
  ...overrides,
});

const draft = () =>
  Prescription.draftFor(anAppointment({ status: AppointmentStatus.COMPLETED, doctorId: 'doc-1' }), 'doc-1', 'rx-1');

describe('Prescription', () => {
  describe('draftFor (BR-05)', () => {
    it('creates a draft bound to the appointment patient', () => {
      const rx = draft();
      expect(rx.status).toBe(P.DRAFT);
      expect(rx.patientId).toBe('pat-1');
      expect(rx.items).toHaveLength(0);
    });

    it.each([AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN, AppointmentStatus.CANCELLED])(
      'refuses an appointment in status %s',
      (status) => {
        expectViolation(() => Prescription.draftFor(anAppointment({ status }), 'doc-1', 'rx'), 'BR-05');
      },
    );

    it('refuses a doctor who did not run the appointment', () => {
      const apt = anAppointment({ status: AppointmentStatus.COMPLETED, doctorId: 'doc-1' });
      expectViolation(() => Prescription.draftFor(apt, 'doc-2', 'rx'), 'BR-05');
    });
  });

  describe('items (BR-06)', () => {
    it('adds and removes items while in draft', () => {
      const rx = draft();
      rx.addItem(item({ dosage: '  2/day ' }));
      expect(rx.items[0].dosage).toBe('2/day');
      rx.removeItem('med-paracetamol');
      expect(rx.items).toHaveLength(0);
    });

    it('refuses a duplicate medication', () => {
      const rx = draft();
      rx.addItem(item());
      expectViolation(() => rx.addItem(item()), 'BR-06');
    });

    it(`refuses more than ${MAX_PRESCRIPTION_ITEMS} items`, () => {
      const rx = draft();
      for (let i = 0; i < MAX_PRESCRIPTION_ITEMS; i += 1) rx.addItem(item({ medicationId: `med-${i}` }));
      expectViolation(() => rx.addItem(item({ medicationId: 'one-too-many' })), 'BR-06');
    });

    it.each([0, -1, 1.5])('refuses quantity %p', (quantity) => {
      expectViolation(() => draft().addItem(item({ quantity })), 'BR-06');
    });

    it.each([
      ['empty dosage', { dosage: ' ' }],
      ['zero duration', { durationDays: 0 }],
      ['duration over a year', { durationDays: 366 }],
      ['missing medication', { medicationId: '' }],
    ])('refuses %s', (_label, overrides) => {
      expectViolation(() => draft().addItem(item(overrides)), 'VALIDATION');
    });

    it('does not leak internal state through the items getter', () => {
      const rx = draft();
      rx.addItem(item());
      (rx.items[0] as PrescriptionItem).quantity = 999;
      expect(rx.items[0].quantity).toBe(2);
    });
  });

  describe('workflow', () => {
    it('signs, then dispenses', () => {
      const rx = draft();
      rx.addItem(item());
      rx.sign(NOW);
      expect(rx.status).toBe(P.SIGNED);
      expect(rx.signedAt).toEqual(NOW);
      rx.dispense();
      expect(rx.status).toBe(P.DISPENSED);
    });

    it('refuses to sign an empty prescription', () => {
      expectViolation(() => draft().sign(NOW), 'BR-06');
    });

    it('freezes a signed prescription', () => {
      const rx = draft();
      rx.addItem(item());
      rx.sign(NOW);
      expectViolation(() => rx.addItem(item({ medicationId: 'other' })), 'BR-06');
      expectViolation(() => rx.removeItem('med-paracetamol'), 'BR-06');
    });

    it('cannot dispense a draft or cancel a dispensed prescription', () => {
      const rx = draft();
      expectViolation(() => rx.dispense(), 'STATE_TRANSITION');
      rx.addItem(item());
      rx.sign(NOW);
      rx.dispense();
      expectViolation(() => rx.cancel(), 'STATE_TRANSITION');
    });

    it('can cancel a draft', () => {
      const rx = draft();
      rx.cancel();
      expect(rx.status).toBe(P.CANCELLED);
    });
  });

  it('restores from persistence without sharing item references', () => {
    const items = [item()];
    const rx = Prescription.restore({
      id: 'rx',
      appointmentId: 'a',
      patientId: 'p',
      doctorId: 'd',
      status: P.DRAFT,
      items,
      signedAt: null,
    });
    items[0].quantity = 50;
    expect(rx.toSnapshot().items[0].quantity).toBe(2);
  });
});
