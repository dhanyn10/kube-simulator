import { syncDeployment } from '@/store/nodeHelpers';
import { logger } from '@/lib/logger';
import { StateCreator } from 'zustand';
import { Node, Edge } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import {
  processWorkloadSimulation,
  calculateReachability,
  SimulationContext,
  updateInternetTraffic
} from '@/lib/simulation';
import {
  stopSimulation as stopSimulationInternal,
  pauseSimulation as pauseSimulationInternal,
  broadcastMetrics,
  hasMonitorError,
  validateHpaTargets,
  getMetricsChannel
} from './simulationManager';
import {
  buildEdgeMaps,
  classifyNodes,
  simulateAllResourceLogs,
} from '../handlers/uiHelpers';
import { dispatchLiveCommand } from '@/store/handlers/liveCommandPort';
export type { MiniMapPosition, UiSlice } from './ui/uiSliceTypes';
import type { UiSlice as UiSliceType } from './ui/uiSliceTypes';
import { createUiModalsSlice } from './ui/uiModalsSlice';
import { createUiSettingsSlice } from './ui/uiSettingsSlice';
import { createUiIamSlice } from './ui/uiIamSlice';
import { createUiTerminalSlice } from './ui/uiTerminalSlice';

const simulationIntervalObj: { current: ReturnType<typeof setInterval> | null } = { current: null };
let simulationTicksCount = 0;

/**
 * Calculates tick interval duration based on simulation speed.
 */
export const getSimulationIntervalDuration = (speed: number): number => {
  const safeSpeed = Math.max(1, speed);
  return Math.max(10, Math.round(150 / safeSpeed));
};

/**
 * Starts or restarts the active simulation timer loop matching the current simulation speed.
 */
const startSimulationTimer = (get: () => FlowState, set: FlowStateSetter) => {
  if (simulationIntervalObj.current) clearInterval(simulationIntervalObj.current);
  const speed = get().simulationSpeed || 1;
  const intervalMs = getSimulationIntervalDuration(speed);

  simulationIntervalObj.current = setInterval(() => {
    simulationTicksCount++;
    const state = get();
    if (!state.isSimulating) {
      if (simulationIntervalObj.current) {
        clearInterval(simulationIntervalObj.current);
        simulationIntervalObj.current = null;
      }
      return;
    }
    runSimulationTick({ state, ticks: simulationTicksCount, set, get });
  }, intervalMs);
};

/**
 * Retrieves the Wails runtime if available.
 * @returns The Wails runtime or undefined.
 */
type FlowStateSetter = (partial: Partial<FlowState> | ((state: FlowState) => Partial<FlowState>)) => void;


/**
 * Appends pod creation activity logs on ticks 1, 2, and 3
 */
const handleTicksActivityLogs = (ticks: number, workloads: Node[], set: FlowStateSetter) => {
  if (ticks === 1) {
    const lines = workloads.map(w => {
      const name = w.data.label || w.id;
      return `${String(name).padEnd(38)} 0/1     Pending             0          1s`;
    });
    set(state => ({ activityLogs: [...state.activityLogs, ...lines] }));
  } else if (ticks === 2) {
    const lines = workloads.map(w => {
      const name = w.data.label || w.id;
      return `${String(name).padEnd(38)} 0/1     ContainerCreating   0          2s`;
    });
    set(state => ({ activityLogs: [...state.activityLogs, ...lines] }));
  } else if (ticks === 3) {
    const lines = workloads.map(w => {
      const name = w.data.label || w.id;
      return `${String(name).padEnd(38)} 1/1     Running             0          3s`;
    });
    set(state => ({ activityLogs: [...state.activityLogs, ...lines] }));
  }
};

/**
 * Helper to transition pending pods to ready
 */
const updatePendingPods = (updatedNodes: Node[], get: () => FlowState): boolean => {
  let hasChanges = false;
  for (let i = 0; i < updatedNodes.length; i++) {
    const node = updatedNodes[i];
    if (node.type === 'Pod' && node.data.status === 'pending') {
      const pendingTicks = (Number(node.data.pendingTicks) || 0) + 1;
      updatedNodes[i] = {
        ...node,
        data: {
          ...node.data,
          pendingTicks,
          status: pendingTicks >= 2 ? 'ready' : 'pending'
        }
      };
      if (pendingTicks >= 2) {
        const addActivityLog = get().addActivityLog;
        addActivityLog(`pod/${node.data.label || node.id} status transitioned from Pending to Running`);
      }
      hasChanges = true;
    }
  }
  return hasChanges;
};

/**
 * Helper to process a single deployment's rolling update step
 */
const processSingleDeploymentRollout = (
  dep: Node,
  depIndex: number,
  updatedNodes: Node[],
  get: () => FlowState
): boolean => {
  if (dep.type !== 'Deployment' || !dep.data.isRollingUpdate) {
    return false;
  }

  const childPods = updatedNodes.filter(n => n.parentId === dep.id && n.type === 'Pod');
  const hasPendingPod = childPods.some(p => p.data.status === 'pending');
  if (hasPendingPod) {
    return false;
  }

  const oldPods = childPods.filter(p => p.data.image !== dep.data.rolloutTargetImage);
  if (oldPods.length > 0) {
    const firstOldPod = oldPods[0];
    const podIdx = updatedNodes.findIndex(n => n.id === firstOldPod.id);
    if (podIdx === -1) return false;

    updatedNodes[podIdx] = {
      ...updatedNodes[podIdx],
      data: {
        ...updatedNodes[podIdx].data,
        status: 'pending',
        pendingTicks: 0,
        image: dep.data.rolloutTargetImage
      }
    };

    const updatedCount = childPods.length - oldPods.length + 1;
    updatedNodes[depIndex] = {
      ...dep,
      data: {
        ...dep.data,
        rolloutStatus: `Updating ${updatedCount}/${childPods.length} replicas...`
      }
    };

    const addActivityLog = get().addActivityLog;
    addActivityLog(`[rollout] Scaling down old replica pod ${firstOldPod.data.label || firstOldPod.id}...`);
    addActivityLog(`[rollout] Scaling up new replica pod with image ${dep.data.rolloutTargetImage}...`);
    return true;
  }

  updatedNodes[depIndex] = {
    ...dep,
    data: {
      ...dep.data,
      isRollingUpdate: false,
      image: dep.data.rolloutTargetImage,
      rolloutStatus: 'Successfully rolled out'
    }
  };

  const addActivityLog = get().addActivityLog;
  addActivityLog(`deployment.apps/${dep.data.label || dep.id} successfully rolled out`);
  return true;
};

/**
 * Helper to process rolling updates for deployments
 */
const updateRollingDeployments = (updatedNodes: Node[], get: () => FlowState): boolean => {
  let hasChanges = false;
  for (let i = 0; i < updatedNodes.length; i++) {
    if (processSingleDeploymentRollout(updatedNodes[i], i, updatedNodes, get)) {
      hasChanges = true;
    }
  }
  return hasChanges;
};

/**
 * Syncs modified node references in place when throttling full store node array commits,
 * preserving traffic minute counters across ticks without triggering ReactFlow re-renders.
 */
const syncInPlaceTrafficNodes = (currentNodes: Node[], updatedNodes: Node[]) => {
  for (let i = 0; i < currentNodes.length; i++) {
    if (currentNodes[i] !== updatedNodes[i]) {
      currentNodes[i] = updatedNodes[i];
    }
  }
};

const collectActiveReachableNodeIds = (internetReachableMap?: Map<string, Set<string>>): Set<string> => {
  const activeReachableNodeIds = new Set<string>();
  if (!internetReachableMap) return activeReachableNodeIds;
  for (const reachableSet of internetReachableMap.values()) {
    for (const id of reachableSet) {
      activeReachableNodeIds.add(id);
    }
  }
  return activeReachableNodeIds;
};

const emitSimulationContextLog = (
  get: () => FlowState,
  level: string,
  message: string,
  category: string
) => {
  if (category === 'Simulation' && (level === 'warning' || level === 'error')) {
    get()?.addActivityLog?.(`[${category}] ${message}`);
  }
  get()?.addLog?.(level as any, message, 'Simulation');
};

const isBroadcastWorkloadNode = (n: Node): boolean =>
  n.type === 'Deployment' ||
  n.type === 'StatefulSet' ||
  n.type === 'ReplicaSet' ||
  (n.type === 'Pod' && !n.parentId);

const shouldCommitNodeArray = (
  hasStructuralChanges: boolean,
  hasTrafficChanges: boolean,
  ticks: number
): boolean => {
  if (hasStructuralChanges) return true;
  if (!hasTrafficChanges) return false;
  return process.env.NODE_ENV === 'test' || ticks % 7 === 0 || ticks <= 3;
};

/**
 * Executes a single tick of the simulation.
 * It updates metrics, processes workloads, and broadcasts changes to the UI and backend.
 *
 * @param params Object containing the current flow state, current tick count, and store setters/getters.
 */
const runSimulationTick = (params: {
  state: FlowState,
  ticks: number,
  set: FlowStateSetter,
  get: () => FlowState
}) => {
  const { state, ticks, set, get } = params;
  const { nodes: currentNodes, edges: currentEdges, simulationMetrics: currentMetrics } = state;
  const newMetrics = { ...currentMetrics };
  const updatedNodes = [...currentNodes];
  let hasStructuralChanges = updatePendingPods(updatedNodes, get);
  if (updateRollingDeployments(updatedNodes, get)) {
    hasStructuralChanges = true;
  }

  const { edgeMap, targetEdgeMap } = buildEdgeMaps(currentEdges);
  const { workloads, internetNodes, nodeMap, childPodMap, nodeIndexMap } = classifyNodes(currentNodes);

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
    internetReachableMap: new Map()
  };

  let hasTrafficChanges = false;
  const activeEdgesSet = new Set(ctx.activeSimulationEdges);
  for (const node of internetNodes) {
    if (updateInternetTraffic(node, ctx).hasChanges) {
      hasTrafficChanges = true;
    }
    const reachable = calculateReachability([node], edgeMap, activeEdgesSet, ctx.nodes);
    ctx.internetReachableMap?.set(node.id, reachable);
  }

  for (const dep of workloads) {
    if (processWorkloadSimulation(dep, ctx).hasChanges) {
      hasStructuralChanges = true;
    }
  }

  const hasActiveInternet = internetNodes.some(n => Number(n.data?.traffic ?? n.data?.trafficSpeed ?? 1) > 0);
  simulateAllResourceLogs(updatedNodes, newMetrics, set, {
    ticks,
    hasActiveInternetTraffic: hasActiveInternet,
    reachableNodeIds: collectActiveReachableNodeIds(ctx.internetReachableMap),
  });

  handleTicksActivityLogs(ticks, workloads, set);

  const shouldCommitNodes = shouldCommitNodeArray(hasStructuralChanges, hasTrafficChanges, ticks);
  if (!shouldCommitNodes && hasTrafficChanges) {
    syncInPlaceTrafficNodes(currentNodes, updatedNodes);
  }

  set({ simulationMetrics: newMetrics, ...(shouldCommitNodes ? { nodes: updatedNodes } : {}) });

  const monitorError = hasMonitorError({ metrics: newMetrics, nodes: updatedNodes });
  if (monitorError) {
    // Pause on the exact tick the monitor turns red; keep chart history and panels intact.
    logger.error('[Simulation] ERROR/OVERLOAD detected in system monitor. Simulation paused, charts stay open in red.');
    pauseSimulationInternal(set, simulationIntervalObj);
  }
  const hasHpa = updatedNodes.some(
    n => n.type === 'HPA' || (Array.isArray(n.data?.hpas) && n.data.hpas.length > 0)
  );
  const latestState = get();
  broadcastMetrics(newMetrics, updatedNodes.filter(isBroadcastWorkloadNode), {
    isSimulating: latestState.isSimulating,
    isPaused: latestState.isPaused,
    speed: state.simulationSpeed,
    hasHpa,
    force: monitorError,
  });
};

/**
 * Returns group strings based on resource types for yaml activity logs
 */
const getResourceGroup = (type: string) => {
  if (type === 'Deployment' || type === 'StatefulSet' || type === 'ReplicaSet') {
    return '.apps';
  } else if (type === 'Ingress') {
    return '.networking.k8s.io';
  } else if (type === 'HPA') {
    return '.autoscaling';
  }
  return '';
};

/**
 * Build initial list of activity logs
 */
const buildInitialActivity = (nodes: Node[]) => {
  const initialActivity: string[] = [
    `$ kubectl apply -f k8s-manifest.yaml`,
  ];

  const k8sResources = nodes.filter(n =>
    ['Deployment', 'ReplicaSet', 'Pod', 'Service', 'Ingress', 'HPA', 'PVC', 'ConfigMap', 'Secret'].includes(n.type)
  );

  if (k8sResources.length > 0) {
    k8sResources.forEach(n => {
      const typeLower = n.type.toLowerCase();
      const group = getResourceGroup(n.type);
      const label = n.data.label || n.id;
      initialActivity.push(`${typeLower}${group}/${label} created`);
    });
  } else {
    initialActivity.push(`No resources defined in the canvas.`);
  }

  initialActivity.push(
    `$ kubectl get pods -w`,
    `${"NAME".padEnd(38)} READY   STATUS              RESTARTS   AGE`
  );

  return initialActivity;
};

/**
 * Build initial map of workload logs
 */
const buildInitialTerminalLogs = (nodes: Node[]) => {
  const initialTerminalLogs: Record<string, string[]> = {};
  nodes.forEach(n => {
    if (n.type === 'Pod' || n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet') {
      const name = n.data.label || n.id;
      const image = n.data.image || 'nginx:latest';
      initialTerminalLogs[n.id] = [
        `$ kubectl logs ${n.type.toLowerCase()}/${name} -f`,
        `Initializing container for ${name}...`,
        `Pulling image "${image}"...`,
        `Successfully pulled image "${image}" in 1.45s`,
        `Creating container...`,
        `Started container!`,
        `Server is now listening on port 80/tcp`,
        `[INFO] Application instance is healthy and ready to accept traffic.`,
      ];
    } else if (n.type === 'Service') {
      const name = n.data.label || n.id;
      const sType = n.data.serviceType || 'ClusterIP';
      initialTerminalLogs[n.id] = [
        `$ kubectl logs svc/${name} [kube-proxy]`,
        `[kube-proxy] Watching service ${name} (${sType})...`,
        `[kube-proxy] Initialized proxy iptables / ipvs rules.`,
      ];
    }
  });
  return initialTerminalLogs;
};

/**
 * Internal logic for starting the simulation.
 * It validates HPA targets, initializes metrics, and sets up the tick interval.
 *
 * @param internetNodeIds Optional list of internet node IDs to start simulation from.
 * @param set Zustand store setter.
 * @param get Zustand store getter.
 */
const startSimulationInternal = (
    internetNodeIds: string[] | undefined,
    set: FlowStateSetter,
    get: () => FlowState
  ) => {
      const { nodes, edges, colorMode, simulationMetrics, isPaused, simulationSpeed, isTerminalAutoOpenOnPlay } = get();

      if (!validateHpaTargets(nodes, edges)) {
          logger.error('[Simulation] ERROR: HPA requires resource limits on target workloads.');
          set({ isSimulating: true, isPaused: false, activeSimulationEdges: [], simulationMetrics: {} });
          setTimeout(() => {
            stopSimulationInternal(set, get, simulationIntervalObj);
          }, 3000);
          return;
      }

      const workloads = nodes.filter(n => n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet' || (n.type === 'Pod' && !n.parentId));
      const hasHpa = nodes.some(
        n => n.type === 'HPA' || (Array.isArray(n.data?.hpas) && n.data.hpas.length > 0)
      );
      broadcastMetrics(simulationMetrics, workloads, {
        isSimulating: true,
        isPaused: false,
        speed: simulationSpeed,
        canStart: true,
        hasInternet: true,
        hasHpa,
      });

      const metricsChannel = getMetricsChannel();
      if (metricsChannel) {
        metricsChannel.postMessage({ type: 'THEME_SYNC', colorMode });
      }

      const edgeMap = new Map<string, Edge[]>();
      for (const edge of edges) {
        const source = String(edge.source);
        const existing = edgeMap.get(source) || [];
        existing.push(edge);
        edgeMap.set(source, existing);
      }

      const startNodes = (Array.isArray(internetNodeIds) && internetNodeIds.length > 0)
        ? nodes.filter(n => internetNodeIds.includes(n.id))
        : nodes.filter(n => n.type === 'Internet');
      if (startNodes.length === 0) return;

      const reachableNodes = calculateReachability(startNodes, edgeMap, edges.map(e => String(e.id)), nodes);
      const activeEdges = edges.filter(e => reachableNodes.has(String(e.source))).map(e => String(e.id));

      // Clear logs and show terminal only when starting fresh (not resuming)
      const initialTerminalLogs = buildInitialTerminalLogs(nodes);

      const internetNode = nodes.find(n => n.type === 'Internet');
      const internetConfigState = internetNode ? {
        configuringNodeId: internetNode.id,
        configuringEdgeId: null,
        isRightSidebarVisible: true,
      } : {};

      set({
        isSimulating: true,
        isPaused: false,
        activeSimulationEdges: activeEdges,
        ...internetConfigState,
        ...(isPaused ? {} : {
          simulationMetrics: {},
          ...(isTerminalAutoOpenOnPlay ? { isTerminalOpen: true } : {}),
          terminalActiveTab: 'activity',
          activityLogs: buildInitialActivity(nodes),
          terminalLogs: initialTerminalLogs,
        })
      });

      if (!isPaused) {
        // Automatically dispatch kubectl apply command when starting simulation
        dispatchLiveCommand('kubectl apply -f k8s-manifest.yaml');
      }

      if (!isPaused) {
        simulationTicksCount = 0;
      }
      startSimulationTimer(get, set);
};

/**
 * Refactored simulation stop logic to keep cognitive complexity low
 */
const handleStopSimulation = (
  nodes: Node[],
  set: FlowStateSetter,
  get: () => FlowState
) => {
  stopSimulationInternal(set, get, simulationIntervalObj);
  const deleteActivity: string[] = [
    `$ kubectl delete -f k8s-manifest.yaml`,
  ];
  const k8sResources = nodes.filter(n =>
    ['Deployment', 'ReplicaSet', 'Pod', 'Service', 'Ingress', 'HPA', 'PVC', 'ConfigMap', 'Secret'].includes(n.type)
  );
  k8sResources.forEach(n => {
    const typeLower = n.type.toLowerCase();
    const group = getResourceGroup(n.type);
    const label = n.data.label || n.id;
    deleteActivity.push(`${typeLower}${group}/${label} deleted`);
  });
  set((state) => ({
    activityLogs: [...state.activityLogs, ...deleteActivity].slice(-200)
  }));
};


/**
 * Creates the UI slice of the flow store: visual state (colorMode, minimapPosition),
 * active-node target selectors for configurational modals (role, configmap, secret,
 * HPA, resource-limit, overview), and persisted-resource lists (savedConfigMaps, savedSecrets)
 * with helpers to replace/append/delete entries.
 *
 * @param set - Zustand setter.
 * @param get - Zustand getter.
 * @returns The UiSlice object (state + actions).
 */
export const createUiSlice: StateCreator<FlowState, [], [], UiSliceType> = (set, get, store) => ({
  ...createUiModalsSlice(set, get, store),
  ...createUiSettingsSlice(set, get, store),
  ...createUiIamSlice(set, get, store),
  ...createUiTerminalSlice(set, get, store),

  isSimulating: false,
  isPaused: false,
  simulationSpeed: 1,
  activeSimulationEdges: [],
  simulationMetrics: {},
  /**
   * Public action to start the simulation.
   * @param internetNodeIds Optional internet node IDs to start from.
   */
  startSimulation: (internetNodeIds) => {
    startSimulationInternal(internetNodeIds, set, get);
  },
  /**
   * Public action to pause the simulation.
   */
  pauseSimulation: () => {
    pauseSimulationInternal(set, simulationIntervalObj);
  },
  /**
   * Public action to stop the simulation.
   */
  setSimulationSpeed: (speed) => {
    set({ simulationSpeed: speed });
    if (get().isSimulating) {
      startSimulationTimer(get, set);
    }
  },
  stopSimulation: () => {
    const { nodes } = get();
    handleStopSimulation(nodes, set, get);
  },
});
