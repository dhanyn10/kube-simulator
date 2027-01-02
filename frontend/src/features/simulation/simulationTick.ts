/**
 * Single-tick simulation processing: workload progress, traffic, metrics, logs, and broadcasts.
 * This module is intentionally independent of React and the UI slice composition.
 */

import type { Node } from '@xyflow/react';
import type { LogLevel } from '@/store/types';
import { logger } from '@/features/logging/logger';
import { resolvePrimaryHpaTarget } from '@/domain/k8s/hpaConfig';
import { syncDeployment } from '@/store/nodeHelpers';
import { calculateReachability } from './simulationReachability';
import { processWorkloadSimulation } from './simulation';
import { updateInternetTraffic } from './simulationTraffic';
import type { SimulationContext } from './simulationTypes';
import {
  buildEdgeMaps,
  classifyNodes,
  simulateAllResourceLogs,
} from '@/store/handlers/uiHelpers';
import {
  broadcastMetrics,
  hasMonitorError,
  pauseSimulation,
} from './simulationManager';
import { handleTicksActivityLogs } from '@/features/logging/simulationLogs';
import type { FlowStateGetter, SimulationTickParams } from '@/store/ui/simulationTypes';

/** Transitions pending pods to ready after two ticks. */
const updatePendingPods = (updatedNodes: Node[], get: FlowStateGetter): boolean => {
  let hasChanges = false;

  for (let i = 0; i < updatedNodes.length; i++) {
    const node = updatedNodes[i];
    if (node.type !== 'Pod' || node.data.status !== 'pending') continue;

    const pendingTicks = (Number(node.data.pendingTicks) || 0) + 1;
    updatedNodes[i] = {
      ...node,
      data: { ...node.data, pendingTicks, status: pendingTicks >= 2 ? 'ready' : 'pending' },
    };

    if (pendingTicks >= 2) {
      get().addActivityLog(`pod/${node.data.label || node.id} status transitioned from Pending to Running`);
    }
    hasChanges = true;
  }

  return hasChanges;
};

/** Advances one deployment's rolling update by a single pod. */
const processSingleDeploymentRollout = (
  dep: Node,
  depIndex: number,
  updatedNodes: Node[],
  get: FlowStateGetter,
): boolean => {
  if (dep.type !== 'Deployment' || !dep.data.isRollingUpdate) return false;

  const childPods = updatedNodes.filter((node) => node.parentId === dep.id && node.type === 'Pod');
  if (childPods.some((pod) => pod.data.status === 'pending')) return false;

  const oldPods = childPods.filter((pod) => pod.data.image !== dep.data.rolloutTargetImage);
  if (oldPods.length > 0) {
    const firstOldPod = oldPods[0];
    const podIndex = updatedNodes.findIndex((node) => node.id === firstOldPod.id);
    if (podIndex === -1) return false;

    updatedNodes[podIndex] = {
      ...updatedNodes[podIndex],
      data: {
        ...updatedNodes[podIndex].data,
        status: 'pending',
        pendingTicks: 0,
        image: dep.data.rolloutTargetImage,
      },
    };

    const updatedCount = childPods.length - oldPods.length + 1;
    updatedNodes[depIndex] = {
      ...dep,
      data: {
        ...dep.data,
        rolloutStatus: `Updating ${updatedCount}/${childPods.length} replicas...`,
      },
    };

    get().addActivityLog(`[rollout] Scaling down old replica pod ${firstOldPod.data.label || firstOldPod.id}...`);
    get().addActivityLog(`[rollout] Scaling up new replica pod with image ${dep.data.rolloutTargetImage}...`);
    return true;
  }

  updatedNodes[depIndex] = {
    ...dep,
    data: {
      ...dep.data,
      isRollingUpdate: false,
      image: dep.data.rolloutTargetImage,
      rolloutStatus: 'Successfully rolled out',
    },
  };
  get().addActivityLog(`deployment.apps/${dep.data.label || dep.id} successfully rolled out`);
  return true;
};

/** Applies rolling updates to every eligible deployment. */
const updateRollingDeployments = (updatedNodes: Node[], get: FlowStateGetter): boolean => {
  let hasChanges = false;
  for (let i = 0; i < updatedNodes.length; i++) {
    if (processSingleDeploymentRollout(updatedNodes[i], i, updatedNodes, get)) {
      hasChanges = true;
    }
  }
  return hasChanges;
};

/** Mutates current nodes in place to preserve traffic counters without a ReactFlow re-render. */
const syncInPlaceTrafficNodes = (currentNodes: Node[], updatedNodes: Node[]): void => {
  for (let i = 0; i < currentNodes.length; i++) {
    if (currentNodes[i] !== updatedNodes[i]) currentNodes[i] = updatedNodes[i];
  }
};

/** Flattens all internet reachability sets into one active node id set. */
const collectActiveReachableNodeIds = (
  internetReachableMap: Map<string, Set<string>>,
): Set<string> => {
  const activeIds = new Set<string>();
  for (const reachableSet of internetReachableMap.values()) {
    for (const id of reachableSet) activeIds.add(id);
  }
  return activeIds;
};

/** Normalizes simulation log levels to the store's supported LogLevel values. */
const normalizeLogLevel = (level: string): LogLevel => {
  switch (level) {
    case 'warning':
      return 'warn';
    case 'warn':
    case 'error':
    case 'fatal':
    case 'info':
      return level;
    default:
      return 'info';
  }
};

/** Routes simulation engine logs to both the activity feed and the log store. */
const emitSimulationContextLog = (
  get: FlowStateGetter,
  level: string,
  message: string,
  category: string,
): void => {
  if (category === 'Simulation' && (level === 'warning' || level === 'error')) {
    get()?.addActivityLog?.(`[${category}] ${message}`);
  }
  get()?.addLog?.(normalizeLogLevel(level), message, 'Simulation');
};

/** Only standalone workloads are mirrored to the detached monitor. */
const isBroadcastWorkloadNode = (node: Node): boolean =>
  node.type === 'Deployment' ||
  node.type === 'StatefulSet' ||
  node.type === 'ReplicaSet' ||
  (node.type === 'Pod' && !node.parentId);

/** Decides whether the full node array must be committed to the store this tick. */
const shouldCommitNodeArray = (
  hasStructuralChanges: boolean,
  hasTrafficChanges: boolean,
  ticks: number,
): boolean => {
  if (hasStructuralChanges) return true;
  if (!hasTrafficChanges) return false;
  return process.env.NODE_ENV === 'test' || ticks % 7 === 0 || ticks <= 3;
};

/** Executes one simulation tick: metrics, workloads, traffic, logs and broadcasts. */
export const runSimulationTick = ({
  state,
  ticks,
  set,
  get,
  simulationInterval,
}: SimulationTickParams): void => {
  const { nodes: currentNodes, edges: currentEdges, simulationMetrics: currentMetrics } = state;
  const newMetrics = { ...currentMetrics };
  const updatedNodes = [...currentNodes];

  let hasStructuralChanges = updatePendingPods(updatedNodes, get);
  if (updateRollingDeployments(updatedNodes, get)) hasStructuralChanges = true;

  const { edgeMap, targetEdgeMap } = buildEdgeMaps(currentEdges);
  const { workloads, internetNodes, nodeMap, childPodMap, nodeIndexMap } = classifyNodes(currentNodes);
  const internetReachableMap = new Map<string, Set<string>>();

  const ctx: SimulationContext = {
    nodes: currentNodes,
    edges: currentEdges,
    activeSimulationEdges: state.activeSimulationEdges,
    updatedNodes,
    newMetrics,
    ticks,
    get,
    set,
    onLog: (level, message, category) => emitSimulationContextLog(get, level, message, category),
    syncDeployment,
    nodeMap,
    edgeMap,
    targetEdgeMap,
    childPodMap,
    internetNodes,
    nodeIndexMap,
    internetReachableMap,
    reachableWorkloadCount: new Map<string, number>(),
    resourceLimitItems: state.savedResourceLimits,
  };

  let hasTrafficChanges = false;
  const activeEdgesSet = new Set(ctx.activeSimulationEdges);
  for (const node of internetNodes) {
    if (updateInternetTraffic(node, ctx).hasChanges) hasTrafficChanges = true;
    const reachable = calculateReachability([node], edgeMap, activeEdgesSet, ctx.nodes);
    internetReachableMap.set(node.id, reachable);
  }

  for (const workload of workloads) {
    if (processWorkloadSimulation(workload, ctx).hasChanges) hasStructuralChanges = true;
  }

  const hasActiveInternet = internetNodes.some(
    (node) => Number(node.data?.traffic ?? node.data?.trafficSpeed ?? 1) > 0,
  );
  simulateAllResourceLogs(updatedNodes, newMetrics, set, {
    ticks,
    hasActiveInternetTraffic: hasActiveInternet,
    reachableNodeIds: collectActiveReachableNodeIds(internetReachableMap),
  });

  handleTicksActivityLogs(ticks, workloads, set, state.activeIdentity);

  const shouldCommitNodes = shouldCommitNodeArray(hasStructuralChanges, hasTrafficChanges, ticks);
  if (!shouldCommitNodes && hasTrafficChanges) syncInPlaceTrafficNodes(currentNodes, updatedNodes);

  set({ simulationMetrics: newMetrics, ...(shouldCommitNodes ? { nodes: updatedNodes } : {}) });

  const monitorError = hasMonitorError({ metrics: newMetrics, nodes: updatedNodes });
  if (monitorError) {
    logger.error('[Simulation] ERROR/OVERLOAD detected in system monitor. Simulation paused, charts stay open in red.');
    pauseSimulation(set, simulationInterval);
  }

  const hasHpa = updatedNodes.some(
    (node) => node.type === 'HPA' || (Array.isArray(node.data?.hpas) && node.data.hpas.length > 0),
  );
  const { targetCPU: hpaTarget } = resolvePrimaryHpaTarget(updatedNodes, currentEdges);
  const latestState = get();
  broadcastMetrics(newMetrics, updatedNodes.filter(isBroadcastWorkloadNode), {
    isSimulating: latestState.isSimulating,
    isPaused: latestState.isPaused,
    speed: state.simulationSpeed,
    hasHpa,
    hpaTarget,
    force: monitorError,
  }, updatedNodes);
};
