import { K8sNodeData } from '@/types';

/**
 * Node data fields written only while a simulation is running. They are never
 * configuration: stopping a simulation must clear every one of them so cards do
 * not keep showing values from a previous run.
 *
 * New autoscaler runtime fields (for example VPA `currentMemory` or scaling
 * recommendations) belong in this list so reset stays automatic.
 */
export const SIMULATION_RUNTIME_FIELDS = [
  'currentCPU',
  'lowCpuTicks',
  'vpaRecommendedCpu',
  'vpaRecommendedMemory',
  'vpaAppliedCpuRequest',
  'vpaAppliedMemoryRequest',
  'vpaSampleCount',
] as const;

type SimulationRuntimeField = (typeof SIMULATION_RUNTIME_FIELDS)[number];

/** Value written when the runtime field is cleared. */
export const SIMULATION_RUNTIME_DEFAULTS: Record<SimulationRuntimeField, unknown> = {
  currentCPU: 0,
  lowCpuTicks: 0,
  vpaRecommendedCpu: '',
  vpaRecommendedMemory: '',
  vpaAppliedCpuRequest: '',
  vpaAppliedMemoryRequest: '',
  vpaSampleCount: 0,
};

/** True when node data still carries a runtime field from an earlier run. */
export const hasSimulationRuntimeState = (data: Partial<K8sNodeData> | undefined): boolean =>
  Boolean(data && SIMULATION_RUNTIME_FIELDS.some((field) => field in data));

/**
 * Returns a copy of node data with every runtime field that is actually present
 * reset to its idle value. Unrelated node data is left untouched, so resetting a
 * canvas does not add runtime fields to nodes that never ran.
 */
export const clearSimulationRuntimeState = <T extends Record<string, any>>(data: T): T => {
  const next: Record<string, any> = { ...data };
  for (const field of SIMULATION_RUNTIME_FIELDS) {
    if (field in next) {
      next[field] = SIMULATION_RUNTIME_DEFAULTS[field];
    }
  }
  return next as T;
};

/**
 * Strips all simulation runtime fields from node data (used when serializing or
 * hydrating saved/autosaved projects so stale runtime values are never persisted).
 */
export const stripSimulationRuntimeState = <T extends Record<string, any>>(data: T): T => {
  const next: Record<string, any> = { ...data };
  for (const field of SIMULATION_RUNTIME_FIELDS) {
    delete next[field];
  }
  return next as T;
};

/**
 * Returns a new nodes array with simulation runtime fields stripped from each node's data.
 */
export const sanitizeNodesRuntimeState = <T extends { data?: Record<string, any> }>(nodes: T[]): T[] =>
  nodes.map((node) => (node.data ? { ...node, data: stripSimulationRuntimeState(node.data) } : node));
