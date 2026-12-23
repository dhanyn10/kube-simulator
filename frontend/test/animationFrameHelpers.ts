/** Resolves after the next scheduled animation frame (or a short timeout fallback). */
export const flushAnimationFrame = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof globalThis.requestAnimationFrame === 'function') {
      globalThis.requestAnimationFrame(() => resolve());
    } else {
      globalThis.setTimeout(resolve, 20);
    }
  });
