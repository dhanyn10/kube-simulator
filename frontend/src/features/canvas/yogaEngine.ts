import { loadYoga } from 'yoga-layout/load';

/** Cached Yoga layout engine type used for deployment pod layout. */
export type YogaEngine = Awaited<ReturnType<typeof loadYoga>>;

let cachedYogaInstance: YogaEngine | null = null;

try {
  cachedYogaInstance = await loadYoga();
} catch {
  cachedYogaInstance = null;
}

/**
 * Returns the currently cached Yoga Layout engine instance.
 *
 * @returns Promise resolving to the cached Yoga Layout engine instance.
 */
export const getYogaEngine = async (): Promise<YogaEngine> => {
  if (cachedYogaInstance) {
    return cachedYogaInstance;
  }
  cachedYogaInstance = await loadYoga();
  return cachedYogaInstance;
};

/**
 * Resets the cached Yoga instance (for test coverage).
 */
export const _resetCachedYogaEngineForTesting = () => {
  cachedYogaInstance = null;
};

/**
 * Returns the currently cached Yoga Layout engine instance synchronously if available.
 *
 * @returns Cached Yoga instance or null if not yet initialized.
 */
export const getYogaInstanceSync = (): YogaEngine | null => {
  return cachedYogaInstance;
};
