import { setLogConsumer } from '@/features/logging/logger';
import { createStore } from 'zustand';
import type { FlowState } from '@/store/types';
import { createFlowSlice } from '@/features/canvas/createFlowSlice';
import { createDeploymentSlice } from '@/store/slices/createDeploymentSlice';
import { createNodeSlice } from '@/store/slices/createNodeSlice';
import { createUiSlice } from '@/store/slices/createUiSlice';
import { createLogSlice } from '@/features/logging/createLogSlice';

export const flowStore = createStore<FlowState>()(
  (set, get, store) => ({
    clipboard: null,
    draggedNodeId: null,
    lastActionId: 'init',
    lastActionName: 'Initialize Store',
    currentProject: null,
    lastSavedSnapshot: null,
    ...createFlowSlice(set, get, store),
    ...createDeploymentSlice(set, get, store),
    ...createNodeSlice(set, get, store),
    ...createUiSlice(set, get, store),
    ...createLogSlice(set, get, store),
  })
);

// Register application log store with the library logger
if (typeof setLogConsumer === 'function') {
  setLogConsumer((level, message, scope) => {
    const store = flowStore.getState();
    if (scope !== undefined) {
      store.addLog?.(level, message, scope);
    } else {
      store.addLog?.(level, message);
    }
  });
}
