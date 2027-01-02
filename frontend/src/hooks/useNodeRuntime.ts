import { useCallback, useSyncExternalStore } from 'react';
import {
  getNodeRuntime,
  subscribeNodeRuntime,
  type NodeRuntimeMetrics,
} from '@/domain/k8s/simulationRuntimeStore';

/**
 * Subscribes to the runtime metrics of a single node. Only components that
 * display live traffic/CPU/autoscaler values should use this hook, so graph
 * updates remain limited to structural changes.
 */
export const useNodeRuntime = (nodeId?: string | null): NodeRuntimeMetrics | undefined => {
  const id = nodeId ? String(nodeId) : '';
  const subscribe = useCallback(
    (onStoreChange: () => void) => (id ? subscribeNodeRuntime(id, onStoreChange) : () => {}),
    [id]
  );
  const getSnapshot = useCallback(() => (id ? getNodeRuntime(id) : undefined), [id]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
};
