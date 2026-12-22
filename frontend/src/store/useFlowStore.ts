import { useStore } from 'zustand';
import type { FlowState } from '@/store/types';
import { flowStore } from './flowStore';
import './flowAutosave';
import './flowHistory';

export {
  formatAutosaveKey,
  getCurrentSessionAutosaveKey,
  setCurrentSessionAutosaveKey,
  getActiveProfileName,
  setAutosaveDebounceMs,
  getAutosaveDebounceMs,
  flushAutosave,
  scheduleAutosave,
  executeAutosave,
} from './flowAutosave';
export { applyHistoryState } from './flowHistory';

if (typeof globalThis !== 'undefined') {
  (globalThis as any).useFlowStore = flowStore;
}

/**
 * The global flow store instance exposed as a Zustand `useStore` hook with attached store methods
 * (`flowStore.setState`, `flowStore.getState`, ...). Works for both selectors and direct state access.
 */
export const useFlowStore = Object.assign(
  <T>(selector: (state: FlowState) => T) => useStore(flowStore, selector),
  flowStore
);
