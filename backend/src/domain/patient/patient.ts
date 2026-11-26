import { ValidationError } from '../shared/domain-error';

const NATIONAL_ID = /^\d{8}$/; // Tunisian CIN
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?\d{8,15}$/;
const EARLIEST_BIRTH_DATE = new Date('1900-01-01T00:00:00Z');

export interface PatientProps {
  id: string;
  nationalId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  birthDate: Date;
  /** Linked login account, if the patient uses the portal. */
  userId: string | null;
}

/**
 * Patient aggregate. Format rules live here; uniqueness of nationalId/email (BR-07)
 * needs the whole dataset, so it is enforced by the RegisterPatient use case + a DB UNIQUE constraint.
 */
export class Patient {
  private constructor(private props: PatientProps) {}

  static register(input: PatientProps, now: Date): Patient {
    return new Patient(validate(input, now));
  }

  static restore(props: PatientProps): Patient {
    return new Patient({ ...props });
  }

  get id(): string { return this.props.id; }
  get nationalId(): string { return this.props.nationalId; }
  get email(): string { return this.props.email; }
  get fullName(): string { return `${this.props.firstName} ${this.props.lastName}`; }
  get userId(): string | null { return this.props.userId; }

  updateContact(contact: Pick<PatientProps, 'email' | 'phone'>, now: Date): void {
    this.props = validate({ ...this.props, ...contact }, now);
  }

  toSnapshot(): Readonly<PatientProps> {
    return { ...this.props };
  }
}

function validate(input: PatientProps, now: Date): PatientProps {
  const nationalId = input.nationalId.trim();
  if (!NATIONAL_ID.test(nationalId)) throw new ValidationError('National ID must be exactly 8 digits');

  const firstName = requireName(input.firstName, 'First name');
  const lastName = requireName(input.lastName, 'Last name');

  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new ValidationError('Email is invalid');

  const phone = input.phone.replace(/[\s.-]/g, '');
  if (!PHONE.test(phone)) throw new ValidationError('Phone number is invalid');

  const birth = input.birthDate.getTime();
  if (Number.isNaN(birth) || birth > now.getTime() || birth < EARLIEST_BIRTH_DATE.getTime()) {
    throw new ValidationError('Birth date is invalid');
  }

  return { ...input, nationalId, firstName, lastName, email, phone, birthDate: new Date(birth) };
}

function requireName(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 100) throw new ValidationError(`${field} must be 1-100 characters`);
  return trimmed;
}
