import { Prisma } from '@prisma/client';
import { BusinessRuleViolation, DomainError } from '../../domain/shared/domain-error';

const CONSTRAINT_RULES: ReadonlyArray<[constraint: string, rule: string, message: string]> = [
  ['appointment_doctor_no_overlap', 'BR-01', 'Doctor already has an appointment in this slot'],
  ['appointment_patient_no_overlap', 'BR-02', 'Patient already has an appointment in this slot'],
];

/**
 * Translates database constraint violations into domain errors, so that a race lost
 * at the database level produces the same, documented business error as the application check.
 */
export function translatePersistenceError(error: unknown, uniqueRule = 'DUPLICATE'): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) translateKnown(error, uniqueRule);

  const message = error instanceof Error ? error.message : '';
  const match = CONSTRAINT_RULES.find(([constraint]) => message.includes(constraint));
  if (match) throw new BusinessRuleViolation(match[1], match[2]);
  throw error;
}

function translateKnown(error: Prisma.PrismaClientKnownRequestError, uniqueRule: string): void {
  if (error.code === 'P2002') {
    const fields = ([] as string[]).concat((error.meta?.target as string[] | string | undefined) ?? []);
    throw new BusinessRuleViolation(uniqueRule, `Value already used for: ${fields.join(', ') || 'unique field'}`);
  }
  if (error.code === 'P2003') {
    throw new DomainError('IN_USE', 'This record is referenced by other data and cannot be removed');
  }
}
