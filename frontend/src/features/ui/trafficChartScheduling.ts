/** Schedules a callback on the next animation frame with a timer fallback. */
export const scheduleFrame = (callback: () => void): number => {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(callback);
  }
  return globalThis.setTimeout(callback, 16) as unknown as number;
};

/** Cancels a frame scheduled by `scheduleFrame`. */
export const cancelFrame = (frameId: number): void => {
  if (typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(frameId);
  } else {
    globalThis.clearTimeout(frameId);
  }
};
