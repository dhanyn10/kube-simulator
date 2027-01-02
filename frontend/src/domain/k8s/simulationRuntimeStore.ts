/**
 * Lightweight per-node simulation runtime metrics store.
 *
 * Traffic, CPU, stabilization counters, and VPA recommendations live here
 * instead of node.data so high-frequency simulation ticks never replace graph
 * nodes or re-render cards that do not display runtime metrics.
 */

export interface NodeRuntimeMetrics {
  currentTraffic?: number;
  currentTrafficWeight?: number;
  currentWeightedTraffic?: number;
  currentHourIndex?: number;
  currentMinuteIndex?: number;
  profileTicks?: number;
  currentCPU?: number;
  lowCpuTicks?: number;
  vpaRecommendedCpu?: string;
  vpaRecommendedMemory?: string;
  vpaAppliedCpuRequest?: string;
  vpaAppliedMemoryRequest?: string;
  vpaSampleCount?: number;
}

/** Minimal read/write contract injected into simulation contexts. */
export interface SimulationRuntimeAccessor {
  get(nodeId: string): NodeRuntimeMetrics | undefined;
  set(nodeId: string, patch: Partial<NodeRuntimeMetrics>): void;
}

const runtimeByNodeId = new Map<string, NodeRuntimeMetrics>();
const nodeListeners = new Map<string, Set<() => void>>();
const storeListeners = new Set<() => void>();

const areRuntimeMetricsEqual = (a: NodeRuntimeMetrics, b: NodeRuntimeMetrics): boolean => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if ((a as Record<string, unknown>)[key] !== (b as Record<string, unknown>)[key]) {
      return false;
    }
  }
  return true;
};

const notifyNode = (nodeId: string): void => {
  nodeListeners.get(nodeId)?.forEach((listener) => listener());
  for (const listener of storeListeners) listener();
};

export const getNodeRuntime = (nodeId: string): NodeRuntimeMetrics | undefined =>
  runtimeByNodeId.get(String(nodeId));

export const setNodeRuntime = (
  nodeId: string,
  patch: Partial<NodeRuntimeMetrics>
): NodeRuntimeMetrics => {
  const id = String(nodeId);
  const existing = runtimeByNodeId.get(id);
  const next: NodeRuntimeMetrics = existing ? { ...existing, ...patch } : { ...patch };
  if (existing && areRuntimeMetricsEqual(existing, next)) {
    return existing;
  }
  runtimeByNodeId.set(id, next);
  notifyNode(id);
  return next;
};

export const clearNodeRuntime = (nodeId: string): void => {
  const id = String(nodeId);
  if (!runtimeByNodeId.has(id)) return;
  runtimeByNodeId.delete(id);
  notifyNode(id);
};

export const clearAllNodeRuntime = (): void => {
  if (runtimeByNodeId.size === 0) return;
  runtimeByNodeId.clear();
  for (const listeners of nodeListeners.values()) {
    for (const listener of listeners) listener();
  }
  for (const listener of storeListeners) listener();
};

export const subscribeNodeRuntime = (
  nodeId: string,
  listener: () => void
): (() => void) => {
  const id = String(nodeId);
  let listeners = nodeListeners.get(id);
  if (!listeners) {
    listeners = new Set();
    nodeListeners.set(id, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners?.delete(listener);
    if (listeners?.size === 0) nodeListeners.delete(id);
  };
};

export const subscribeNodeRuntimeStore = (listener: () => void): (() => void) => {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
};

/** Global runtime accessor wired into the canvas simulation context. */
export const canvasRuntimeStore: SimulationRuntimeAccessor = {
  get: getNodeRuntime,
  set: (nodeId, patch) => {
    setNodeRuntime(nodeId, patch);
  },
};
