import { AuditEntry, AuditLog } from '../../src/application/ports/audit-log';
import { Clock } from '../../src/application/ports/clock';
import { DoctorDirectory, MedicationCatalog } from '../../src/application/ports/directories';
import { IdGenerator } from '../../src/application/ports/id-generator';
import { UnitOfWork } from '../../src/application/ports/unit-of-work';
import { Actor } from '../../src/application/shared/actor';
import { Patient, PatientProps } from '../../src/domain/patient/patient';
import { PatientRepository } from '../../src/domain/patient/patient.repository';
import { Prescription, PrescriptionProps } from '../../src/domain/prescription/prescription';
import { PrescriptionRepository } from '../../src/domain/prescription/prescription.repository';
import { Appointment, AppointmentProps } from '../../src/domain/scheduling/appointment';
import { AppointmentRepository } from '../../src/domain/scheduling/appointment.repository';
import { Role } from '../../src/domain/shared/role';
import { IssuedToken, PasswordHasher, TokenIssuer } from '../../src/application/ports/security';
import { UserAccount } from '../../src/domain/identity/user-account';
import { UserAccountRepository } from '../../src/domain/identity/user-account.repository';
import { ConsultationNote } from '../../src/domain/scheduling/consultation-note';
import { ConsultationNoteRepository } from '../../src/domain/scheduling/consultation-note.repository';
import { NOW } from './domain-builders';

/** Something whose state can be saved and restored by the in-memory unit of work. */
interface Transactional {
  checkpoint(): () => void;
}

/**
 * Rows are stored as snapshots and rehydrated on read, like a real database:
 * a test can never pass just because it kept a reference to the same object.
 */
class Table<Row> implements Transactional {
  rows = new Map<string, Row>();

  checkpoint(): () => void {
    const copy = new Map(this.rows);
    return () => {
      this.rows = copy;
    };
  }
}

export class InMemoryAppointmentRepository implements AppointmentRepository {
  readonly table = new Table<AppointmentProps>();

  async findById(id: string): Promise<Appointment | null> {
    const row = this.table.rows.get(id);
    return row ? Appointment.restore(row) : null;
  }

  async findByDoctorBetween(doctorId: string, from: Date, to: Date): Promise<Appointment[]> {
    return this.all().filter((a) => a.doctorId === doctorId && a.slot.start < to && from < a.slot.end);
  }

  async findByPatientFrom(patientId: string, from: Date): Promise<Appointment[]> {
    return this.all().filter((a) => a.patientId === patientId && a.slot.end > from);
  }

  async save(appointment: Appointment): Promise<void> {
    this.table.rows.set(appointment.id, { ...appointment.toSnapshot() });
  }

  seed(...appointments: Appointment[]): void {
    appointments.forEach((a) => this.table.rows.set(a.id, { ...a.toSnapshot() }));
  }

  private all(): Appointment[] {
    return [...this.table.rows.values()].map((row) => Appointment.restore(row));
  }
}

export class InMemoryPatientRepository implements PatientRepository {
  readonly table = new Table<PatientProps>();

  async findById(id: string): Promise<Patient | null> {
    return this.find((p) => p.id === id);
  }

  async findByNationalId(nationalId: string): Promise<Patient | null> {
    return this.find((p) => p.nationalId === nationalId);
  }

  async findByEmail(email: string): Promise<Patient | null> {
    return this.find((p) => p.email === email);
  }

  async save(patient: Patient): Promise<void> {
    this.table.rows.set(patient.id, { ...patient.toSnapshot() });
  }

  get count(): number {
    return this.table.rows.size;
  }

  private find(predicate: (row: PatientProps) => boolean): Patient | null {
    const row = [...this.table.rows.values()].find(predicate);
    return row ? Patient.restore(row) : null;
  }
}

export class InMemoryPrescriptionRepository implements PrescriptionRepository {
  readonly table = new Table<PrescriptionProps>();

  async findById(id: string): Promise<Prescription | null> {
    const row = this.table.rows.get(id);
    return row ? Prescription.restore(row) : null;
  }

  async save(prescription: Prescription): Promise<void> {
    this.table.rows.set(prescription.id, { ...prescription.toSnapshot() });
  }
}

export class InMemoryAuditLog implements AuditLog, Transactional {
  entries: AuditEntry[] = [];
  /** Simulates an infrastructure failure on the next write. */
  failNext = false;

  async record(entry: AuditEntry): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('Audit store unavailable');
    }
    this.entries.push(entry);
  }

  checkpoint(): () => void {
    const length = this.entries.length;
    return () => {
      this.entries = this.entries.slice(0, length);
    };
  }

  actions(): string[] {
    return this.entries.map((e) => e.action);
  }
}

/** All-or-nothing: on any error, every participant is restored to its state before `run`. */
export class InMemoryUnitOfWork implements UnitOfWork {
  constructor(private readonly participants: readonly Transactional[]) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    const restores = this.participants.map((p) => p.checkpoint());
    try {
      return await work();
    } catch (error) {
      restores.forEach((restore) => restore());
      throw error;
    }
  }
}

export class FixedClock implements Clock {
  constructor(public current: Date = NOW) {}

  now(): Date {
    return new Date(this.current.getTime());
  }
}

export class SequentialIds implements IdGenerator {
  private n = 0;

  next(): string {
    this.n += 1;
    return `id-${this.n}`;
  }
}

export class InMemoryDirectory implements DoctorDirectory, MedicationCatalog {
  constructor(private readonly ids: readonly string[]) {}

  async exists(id: string): Promise<boolean> {
    return this.ids.includes(id);
  }
}

export class InMemoryUserAccounts implements UserAccountRepository {
  readonly rows = new Map<string, UserAccount>();

  async findByEmail(email: string): Promise<UserAccount | null> {
    return [...this.rows.values()].find((u) => u.email === email) ?? null;
  }

  async saveLoginState(account: UserAccount): Promise<void> {
    this.rows.set(account.id, account);
  }
}

/** Fake hasher: hash(p) = "hashed:" + p. Records whether a dummy comparison happened. */
export class FakeHasher implements PasswordHasher {
  dummyComparisons = 0;

  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }

  async verify(plain: string, hash: string | null): Promise<boolean> {
    if (hash === null) {
      this.dummyComparisons += 1;
      return false;
    }
    return hash === `hashed:${plain}`;
  }
}

export class FakeTokens implements TokenIssuer {
  async issue(actor: Actor): Promise<IssuedToken> {
    return { accessToken: `token-for-${actor.userId}`, expiresIn: '30m' };
  }
}

export class InMemoryNotes implements ConsultationNoteRepository {
  readonly notes: ConsultationNote[] = [];

  async add(note: ConsultationNote): Promise<void> {
    this.notes.push(note);
  }
}

export const actors = {
  admin: { userId: 'u-admin', role: Role.ADMIN, doctorId: null, patientId: null },
  receptionist: { userId: 'u-recep', role: Role.RECEPTIONIST, doctorId: null, patientId: null },
  doctor1: { userId: 'u-doc1', role: Role.DOCTOR, doctorId: 'doc-1', patientId: null },
  doctor2: { userId: 'u-doc2', role: Role.DOCTOR, doctorId: 'doc-2', patientId: null },
  patient1: { userId: 'u-pat1', role: Role.PATIENT, doctorId: null, patientId: 'pat-1' },
  patient2: { userId: 'u-pat2', role: Role.PATIENT, doctorId: null, patientId: 'pat-2' },
} satisfies Record<string, Actor>;

export function aPatient(id: string, overrides: Partial<PatientProps> = {}): Patient {
  return Patient.restore({
    id,
    nationalId: id === 'pat-1' ? '11111111' : '22222222',
    firstName: 'Test',
    lastName: id,
    email: `${id}@mail.tn`,
    phone: '22333444',
    birthDate: new Date('1990-01-01T00:00:00Z'),
    userId: null,
    ...overrides,
  });
}

/** Fully wired in-memory application context, with patients pat-1/pat-2 and doctors doc-1/doc-2. */
export function makeContext() {
  const appointments = new InMemoryAppointmentRepository();
  const patients = new InMemoryPatientRepository();
  const prescriptions = new InMemoryPrescriptionRepository();
  const audit = new InMemoryAuditLog();
  const ctx = {
    appointments,
    patients,
    prescriptions,
    audit,
    clock: new FixedClock(),
    ids: new SequentialIds(),
    doctors: new InMemoryDirectory(['doc-1', 'doc-2']),
    medications: new InMemoryDirectory(['med-paracetamol', 'med-amoxicillin']),
    uow: new InMemoryUnitOfWork([appointments.table, patients.table, prescriptions.table, audit]),
  };
  patients.table.rows.set('pat-1', aPatient('pat-1').toSnapshot());
  patients.table.rows.set('pat-2', aPatient('pat-2').toSnapshot());
  return ctx;
}

export type TestContext = ReturnType<typeof makeContext>;
