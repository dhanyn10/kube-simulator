/**
 * Simulation lifecycle runtime: timers, start/resume, pause, stop, and speed changes.
 * Runtime side effects stay here so the UI slice only exposes a stable action contract.
 */

import type { Edge, Node } from '@xyflow/react';
import { logger } from '@/features/logging/logger';
import { clearAllNodeRuntime } from '@/domain/k8s/simulationRuntimeStore';
import { calculateReachability } from './simulationReachability';
import { resolvePrimaryHpaTarget } from '@/domain/k8s/hpaConfig';
import { dispatchLiveCommand } from '@/features/terminal/liveCommandPort';
import {
  broadcastMetrics,
  getMetricsChannel,
  pauseSimulation,
  stopSimulation,
  validateHpaTargets,
} from './simulationManager';
import {
  appendActivityLines,
  buildInitialActivity,
  buildInitialTerminalLogs,
  buildStopActivity,
} from '@/features/logging/simulationLogs';
import { getSimulationIntervalDuration } from './simulationTiming';
import { runSimulationTick } from './simulationTick';
import { resetSyntheticLogThrottle } from '@/features/logging/logThrottle';
import {
  beginSimulationMetricRun,
  flushSimulationMetricHistory,
} from './metricHistoryRecorder';
import type {
  FlowStateGetter,
  FlowStateSetter,
  SimulationIntervalRef,
} from '@/store/ui/simulationTypes';

/** Single active timer shared by all simulation runtime actions. */
export const simulationInterval: SimulationIntervalRef = { current: null };
let simulationTicksCount = 0;
let pendingValidationStop: ReturnType<typeof setTimeout> | null = null;

/** Cancels a scheduled HPA-validation stop so it cannot kill a newer run. */
const clearPendingValidationStop = (): void => {
  if (pendingValidationStop === null) return;
  clearTimeout(pendingValidationStop);
  pendingValidationStop = null;
};

/** Starts or restarts the timer loop at the currently selected speed. */
const startSimulationTimer = (get: FlowStateGetter, set: FlowStateSetter): void => {
  if (simulationInterval.current) clearInterval(simulationInterval.current);

  const speed = get().simulationSpeed || 1;
  simulationInterval.current = setInterval(() => {
    simulationTicksCount++;
    const state = get();

    if (!state.isSimulating) {
      if (simulationInterval.current) {
        clearInterval(simulationInterval.current);
        simulationInterval.current = null;
      }
      return;
    }

    runSimulationTick({ state, ticks: simulationTicksCount, set, get, simulationInterval });
  }, getSimulationIntervalDuration(speed));
};

/** Starts a fresh simulation, or resumes one that was paused. */
export const startSimulationRuntime = (
  internetNodeIds: string[] | undefined,
  set: FlowStateSetter,
  get: FlowStateGetter,
): void => {
  clearPendingValidationStop();
  const { nodes, edges, colorMode, simulationMetrics, isPaused, simulationSpeed, isTerminalAutoOpenOnPlay, savedResourceLimits } = get();

  if (!validateHpaTargets(nodes, edges, savedResourceLimits)) {
    logger.error('[Simulation] ERROR: HPA requires matching resource requests on target workloads.');
    set({ isSimulating: true, isPaused: false, activeSimulationEdges: [], simulationMetrics: {} });
    pendingValidationStop = setTimeout(() => {
      pendingValidationStop = null;
      stopSimulation(set, get, simulationInterval);
    }, 3000);
    return;
  }

  const workloads = nodes.filter((node) =>
    node.type === 'Deployment' ||
    node.type === 'StatefulSet' ||
    node.type === 'ReplicaSet' ||
    (node.type === 'Pod' && !node.parentId),
  );
  const hasHpa = nodes.some(
    (node) => node.type === 'HPA' || (Array.isArray(node.data?.hpas) && node.data.hpas.length > 0),
  );
  const { targetCPU: hpaTarget } = resolvePrimaryHpaTarget(nodes, edges);

  const startNodes = Array.isArray(internetNodeIds) && internetNodeIds.length > 0
    ? nodes.filter((node) => internetNodeIds.includes(node.id))
    : nodes.filter((node) => node.type === 'Internet');
  if (startNodes.length === 0) {
    logger.warn('[Simulation] No Internet traffic source found; simulation will not start.');
    set({ isSimulating: false, isPaused: false });
    return;
  }

  if (!isPaused) {
    clearAllNodeRuntime();
    beginSimulationMetricRun();
  }

  broadcastMetrics(simulationMetrics, workloads, {
    isSimulating: true,
    isPaused: false,
    speed: simulationSpeed,
    canStart: true,
    hasInternet: true,
    hasHpa,
    hpaTarget,
  }, nodes);

  getMetricsChannel()?.postMessage({ type: 'THEME_SYNC', colorMode });

  const edgeMap = new Map<string, Edge[]>();
  for (const edge of edges) {
    const source = String(edge.source);
    const existing = edgeMap.get(source) ?? [];
    existing.push(edge);
    edgeMap.set(source, existing);
  }

  const reachableNodes = calculateReachability(startNodes, edgeMap, edges.map((edge) => String(edge.id)), nodes);
  const activeEdges = edges
    .filter((edge) => reachableNodes.has(String(edge.source)))
    .map((edge) => String(edge.id));

  const internetNode = nodes.find((node) => node.type === 'Internet');
  const internetConfigState = internetNode
    ? {
        configuringNodeId: internetNode.id,
        configuringEdgeId: null,
        isRightSidebarVisible: true,
      }
    : {};

  set({
    isSimulating: true,
    isPaused: false,
    activeSimulationEdges: activeEdges,
    ...internetConfigState,
    ...(isPaused
      ? {}
      : {
          simulationMetrics: {},
          ...(isTerminalAutoOpenOnPlay ? { isTerminalOpen: true } : {}),
          terminalActiveTab: 'activity',
          activityLogs: buildInitialActivity(nodes),
          terminalLogs: buildInitialTerminalLogs(nodes),
        }),
  });

  if (!isPaused) {
    dispatchLiveCommand('kubectl apply -f k8s-manifest.yaml');
    simulationTicksCount = 0;
  }
  startSimulationTimer(get, set);
};

/** Pauses the simulation without discarding metrics or progress. */
export const pauseSimulationRuntime = (set: FlowStateSetter): void => {
  clearPendingValidationStop();
  pauseSimulation(set, simulationInterval);
  void flushSimulationMetricHistory();
};

/** Stops the simulation, resets runtime node fields and appends delete logs. */
export const stopSimulationRuntime = (
  nodes: Node[],
  set: FlowStateSetter,
  get: FlowStateGetter,
): void => {
  clearPendingValidationStop();
  stopSimulation(set, get, simulationInterval);
  resetSyntheticLogThrottle();
  appendActivityLines(set, buildStopActivity(nodes), get().activeIdentity);
  void flushSimulationMetricHistory();
};

/** Changes speed and, when live, restarts the timer at the new interval. */
export const setSimulationSpeedRuntime = (
  speed: 1 | 5 | 10,
  set: FlowStateSetter,
  get: FlowStateGetter,
): void => {
  set({ simulationSpeed: speed });
  if (get().isSimulating) startSimulationTimer(get, set);
};
