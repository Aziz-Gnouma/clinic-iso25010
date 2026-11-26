/** Time is a dependency: injecting it makes every time-based rule deterministic in tests. */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol('Clock');
