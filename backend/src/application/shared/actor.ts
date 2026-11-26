import { Role } from '../../domain/shared/role';
import { ForbiddenError, NotFoundError } from './application-error';

/** The authenticated user performing a use case, as resolved by the presentation layer. */
export interface Actor {
  userId: string;
  role: Role;
  /** Set when role = DOCTOR. */
  doctorId: string | null;
  /** Set when role = PATIENT. */
  patientId: string | null;
}

export function assertRole(actor: Actor, allowed: readonly Role[]): void {
  if (!allowed.includes(actor.role)) {
    throw new ForbiddenError(`Role ${actor.role} cannot perform this action`);
  }
}

/** A patient may only act on their own record; staff roles are not restricted here. */
export function assertPatientOwnership(actor: Actor, patientId: string): void {
  if (actor.role === Role.PATIENT && actor.patientId !== patientId) {
    throw new ForbiddenError('Patients can only access their own records');
  }
}

/** A doctor may only act on their own appointments/prescriptions. */
export function assertDoctorOwnership(actor: Actor, doctorId: string): void {
  if (actor.role === Role.DOCTOR && actor.doctorId !== doctorId) {
    throw new ForbiddenError('Doctors can only act on their own appointments');
  }
}

export function requireDoctorId(actor: Actor): string {
  if (actor.role !== Role.DOCTOR || !actor.doctorId) {
    throw new ForbiddenError('Only doctors can perform this action');
  }
  return actor.doctorId;
}

export async function findOrFail<T>(lookup: Promise<T | null>, entity: string, id: string): Promise<T> {
  const found = await lookup;
  if (found === null) throw new NotFoundError(entity, id);
  return found;
}
