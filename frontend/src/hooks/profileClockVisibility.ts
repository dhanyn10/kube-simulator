import { setProfileSimulationClock, type ProfileSimulationClock } from '@/store/simulationClock';

let pendingClock: ProfileSimulationClock | null = null;
let listenerBound = false;

const isDocumentHidden = (): boolean =>
  typeof document !== 'undefined' && Boolean(document.hidden);

/** Applies a queued clock update once the detached window becomes visible again. */
export const flushPendingProfileClock = (): void => {
  if (isDocumentHidden() || !pendingClock) return;
  const nextClock = pendingClock;
  pendingClock = null;
  setProfileSimulationClock(nextClock);
};

const bindVisibilityListener = (): void => {
  if (listenerBound || typeof document === 'undefined') return;
  listenerBound = true;
  document.addEventListener('visibilitychange', flushPendingProfileClock);
};

/**
 * Applies clock updates only while the window is visible. Hidden detached windows
 * keep just the latest pending clock and flush it on `visibilitychange`.
 */
export const applyProfileClockWhenVisible = (clock: ProfileSimulationClock): void => {
  if (!isDocumentHidden()) {
    pendingClock = null;
    setProfileSimulationClock(clock);
    return;
  }
  pendingClock = clock;
  bindVisibilityListener();
};
