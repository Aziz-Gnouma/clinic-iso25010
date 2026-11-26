import { InvalidStateTransition } from './domain-error';

export type TransitionTable<S extends string> = Readonly<Record<S, readonly S[]>>;

export function canTransition<S extends string>(table: TransitionTable<S>, from: S, to: S): boolean {
  // SAST triage: `from` is a typed status enum, never user input -> not an injection sink.
  // eslint-disable-next-line security/detect-object-injection
  return table[from].includes(to);
}

export function assertTransition<S extends string>(
  entity: string,
  table: TransitionTable<S>,
  from: S,
  to: S,
): void {
  if (!canTransition(table, from, to)) {
    throw new InvalidStateTransition(entity, from, to);
  }
}
