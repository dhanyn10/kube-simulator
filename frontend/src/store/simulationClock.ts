/**
 * Lightweight external store for the detached Traffic Profile's simulation clock.
 * Keeping clock/traffic out of the flow store's `nodes` array avoids cloning and
 * re-rendering the whole detached shell on every simulation tick.
 */
export interface ProfileSimulationClock {
  readonly nodeId: string | null;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly currentTraffic?: number;
}

const EMPTY_CLOCK: ProfileSimulationClock = { nodeId: null };
let snapshot: ProfileSimulationClock = EMPTY_CLOCK;
const listeners = new Set<() => void>();

const isSameClock = (a: ProfileSimulationClock, b: ProfileSimulationClock): boolean =>
  a.nodeId === b.nodeId &&
  a.currentHourIndex === b.currentHourIndex &&
  a.currentMinuteIndex === b.currentMinuteIndex &&
  a.currentTraffic === b.currentTraffic;

export const getProfileSimulationClock = (): ProfileSimulationClock => snapshot;

export const subscribeProfileSimulationClock = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setProfileSimulationClock = (next: ProfileSimulationClock): void => {
  if (isSameClock(snapshot, next)) return;
  snapshot = next;
  for (const listener of listeners) listener();
};

export const resetProfileSimulationClock = (): void => {
  if (snapshot === EMPTY_CLOCK) return;
  snapshot = EMPTY_CLOCK;
  for (const listener of listeners) listener();
};
