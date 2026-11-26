import { Patient, PatientProps } from '../../../src/domain/patient/patient';
import { expectViolation, NOW } from '../../support/domain-builders';

const input = (overrides: Partial<PatientProps> = {}): PatientProps => ({
  id: 'pat-1',
  nationalId: '12345678',
  firstName: ' Amira ',
  lastName: 'Ben Salah',
  email: ' Amira.BenSalah@Example.TN ',
  phone: '+216 22 333 444',
  birthDate: new Date('1990-05-12T00:00:00Z'),
  userId: null,
  ...overrides,
});

describe('Patient', () => {
  it('normalises its data on registration', () => {
    const patient = Patient.register(input(), NOW);
    const snapshot = patient.toSnapshot();
    expect(patient.fullName).toBe('Amira Ben Salah');
    expect(patient.email).toBe('amira.bensalah@example.tn');
    expect(snapshot.phone).toBe('+21622333444');
  });

  it.each([
    ['a 7-digit national ID', { nationalId: '1234567' }],
    ['a national ID with letters', { nationalId: '1234567A' }],
    ['an empty first name', { firstName: '  ' }],
    ['a malformed email', { email: 'amira@' }],
    ['a malformed phone', { phone: '12-34' }],
    ['a birth date in the future', { birthDate: new Date('2030-01-01') }],
    ['a birth date before 1900', { birthDate: new Date('1899-12-31') }],
    ['an invalid birth date', { birthDate: new Date('nope') }],
  ])('rejects %s', (_label, overrides) => {
    expectViolation(() => Patient.register(input(overrides), NOW), 'VALIDATION');
  });

  it('re-validates contact updates', () => {
    const patient = Patient.register(input(), NOW);
    patient.updateContact({ email: 'NEW@mail.tn', phone: '98765432' }, NOW);
    expect(patient.email).toBe('new@mail.tn');
    expectViolation(() => patient.updateContact({ email: 'broken', phone: '98765432' }, NOW), 'VALIDATION');
    expect(patient.email).toBe('new@mail.tn');
  });
});
