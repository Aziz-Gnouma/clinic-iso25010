/**
 * Runs `work` atomically: every repository write and audit entry inside it
 * is committed together or rolled back together (ISO 25010 — Reliability).
 */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}

export const UNIT_OF_WORK = Symbol('UnitOfWork');
