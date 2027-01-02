import { Node } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { K8sNodeData } from '@/types';
import { clearSimulationRuntimeState, hasSimulationRuntimeState } from '@/domain/k8s/simulationRuntimeState';
import { clearAllNodeRuntime } from '@/domain/k8s/simulationRuntimeStore';

const resetAutoscalerRuntime = (n: Node): Node => {
  const data = n.data as K8sNodeData;
  const isWorkload = n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet';
  if (!isWorkload && !hasSimulationRuntimeState(data)) {
    return n;
  }
  const cleared = clearSimulationRuntimeState(data);
  if (isWorkload) {
    // Workloads always expose the scale-down counter, even before their first tick.
    return { ...n, data: { ...cleared, lowCpuTicks: 0 } };
  }
  return n.type === 'HPA' ? { ...n, data: cleared } : n;
};

/**
 * Resets dynamic simulation runtime fields on nodes back to their idle/initial state.
 * Restores Pods from 'crashing' back to 'ready' or 'pending', resets PVCs to 'Pending',
 * resets Internet traffic profile indices, and clears autoscaler runtime gauges
 * (`currentCPU`, `lowCpuTicks`) so a stopped run leaves no stale values behind.
 *
 * @param nodes List of canvas nodes to reset
 * @returns Reconciled nodes with runtime fields cleared
 */
export const resetSimulationNodes = (nodes: Node[]): Node[] => {
  return nodes.map(n => {
    if (n.type === 'PVC') {
      return { ...n, data: { ...n.data, pvcStatus: 'Pending' } };
    }
    if (n.type === 'Internet') {
      return {
        ...n,
        data: {
          ...n.data,
          currentHourIndex: 0,
          currentMinuteIndex: 0,
          profileTicks: 0,
          currentTrafficWeight: undefined,
          currentWeightedTraffic: undefined,
        },
      };
    }
    if (n.type === 'Pod') {
      const podData = n.data as K8sNodeData;
      const initialStatus = podData.image ? 'ready' : 'pending';
      return {
        ...n,
        data: {
          ...podData,
          status: initialStatus,
          simulatedFailureCM: undefined,
          simulatedFailureSecret: undefined,
        }
      };
    }
    return resetAutoscalerRuntime(n);
  });
};

/**
 * Pauses the simulation without resetting metrics or traffic positions.
 * @param set Zustand store setter.
 * @param simulationInterval Ref to the current interval object.
 */
export const pauseSimulation = (set: (state: Partial<FlowState>) => void, simulationInterval: { current: ReturnType<typeof setInterval> | null }) => {
  if (simulationInterval.current) {
    clearInterval(simulationInterval.current);
    simulationInterval.current = null;
  }
  set({ isSimulating: false, isPaused: true });
};

/**
 * Stops the simulation and resets relevant state.
 * @param set Zustand store setter.
 * @param get Zustand store getter.
 * @param simulationInterval Ref to the current interval object.
 */
export const stopSimulation = (set: (state: Partial<FlowState>) => void, get: () => FlowState, simulationInterval: { current: ReturnType<typeof setInterval> | null }) => {
  if (simulationInterval.current) {
    clearInterval(simulationInterval.current);
    simulationInterval.current = null;
  }
  const resetNodes = resetSimulationNodes(get().nodes);
  clearAllNodeRuntime();
  set({ isSimulating: false, isPaused: false, activeSimulationEdges: [], simulationMetrics: {}, nodes: resetNodes });
};

/**
 * Determines whether the canvas has sufficient components to start simulation.
 * Requires at least one Internet node for traffic.
 */
export const canStartSimulation = (nodes: Node[]): boolean => {
  if (!nodes || nodes.length === 0) return false;
  return nodes.some((n) => n.type === 'Internet');
};
