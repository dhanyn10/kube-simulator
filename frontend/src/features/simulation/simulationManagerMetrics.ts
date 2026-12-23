import { Node } from '@xyflow/react';
import type { SimulationMetricPoint } from '@/store/types';
import { K8sNodeData } from '@/types';
import { HPA_DEFAULT_TARGET_CPU, resolveWorkloadHpaConfigs } from '@/domain/k8s/hpaConfig';
import { getBackendGateway } from '@/gateway';
import { compactMonitorMetrics } from '@/lib/monitorMetricsWindow';
import {
  captureMetricHistory,
  flushSimulationMetricHistory,
} from './metricHistoryRecorder';

// Centralize side-effect handlers. The channel is created lazily so importing
// this module never throws in environments without `BroadcastChannel`.
let metricsChannel: BroadcastChannel | null | undefined;

/**
 * Retrieves the Wails runtime if available.
 * @returns The Wails runtime or undefined.
 */
const getRuntime = () => (globalThis as any).runtime;

let lastBroadcastTimestamp = 0;
let lastBackendSnapshotTimestamp = 0;

const getBroadcastThrottleMs = (speed: number): number => {
  if (speed >= 10) return 100;
  if (speed >= 5) return 60;
  return 30;
};

/** Treats a Pod as ready when the simulation marked it ready, or when it is
 *  still unmarked but has an image configured (pre-first-tick state). */
const isPodReady = (pod: Node): boolean => {
  const data = pod.data as K8sNodeData;
  return data?.status === 'ready' || (data?.status === undefined && Boolean(data?.image));
};

/**
 * Counts ready replicas for a workload from its child Pods.
 *
 * Workloads without explicit child Pods (the common canvas case) report their
 * desired replicas as ready, so the dashboard does not show a false degradation.
 * Workloads that do own Pods reflect the real `pending`/`crashing`/`ready` status.
 *
 * @param workload Workload node (or standalone Pod) to inspect.
 * @param allNodes All canvas nodes, used to find child Pods.
 * @returns Number of ready replicas, clamped to the desired replica count.
 */
export const countReadyReplicas = (workload: Node, allNodes?: Node[]): number => {
  const desired = Math.max(0, Number(workload.data?.replicas) || 1);
  if (workload.type === 'Pod') {
    return Math.min(desired, isPodReady(workload) ? 1 : 0);
  }
  if (!allNodes) return desired;

  const childPods = allNodes.filter(
    (node) => node.type === 'Pod' && (node.parentId === workload.id || node.data?.parentId === workload.id),
  );
  if (childPods.length === 0) return desired;

  const ready = childPods.filter(isPodReady).length;
  return Math.min(desired, ready);
};

/**
 * Broadcasts metrics to detached monitoring window and Wails backend.
 * Dynamically throttles high-speed 10x simulation to ~10 FPS (100ms) to prevent IPC flooding and GC freezes.
 * @param metrics The current simulation metrics.
 * @param workloads List of active workload nodes.
 * @param extraState Optional simulation state flags overriding the payload defaults.
 * @param allNodes All canvas nodes; used to derive each workload's ready replica count.
 */
export const broadcastMetrics = (
  metrics: Record<string, SimulationMetricPoint[]>,
  workloads: Node[],
  extraState?: {
    isSimulating?: boolean;
    isPaused?: boolean;
    speed?: number;
    canStart?: boolean;
    hasInternet?: boolean;
    hasHpa?: boolean;
    hpaTarget?: number;
    force?: boolean;
  },
  allNodes?: Node[]
) => {
  const isLive = Boolean(extraState?.isSimulating && !extraState?.isPaused);
  const shouldCaptureHistory = Boolean(extraState?.isSimulating || extraState?.isPaused);
  if (shouldCaptureHistory) {
    captureMetricHistory(metrics);
    if (extraState?.isPaused) {
      void flushSimulationMetricHistory();
    }
  }
  const now = Date.now();
  const speed = extraState?.speed ?? 1;
  const throttleMs = getBroadcastThrottleMs(speed);

  if (
    process.env.NODE_ENV !== 'test' &&
    isLive &&
    !extraState?.force &&
    now - lastBroadcastTimestamp < throttleMs
  ) {
    return;
  }
  lastBroadcastTimestamp = now;

  const canStart = extraState?.canStart ?? (extraState?.hasInternet ?? false);
  const hasWorkloadHpa = workloads.some(d => Array.isArray(d.data?.hpas) && d.data.hpas.length > 0);
  const hasHpa = extraState?.hasHpa ?? hasWorkloadHpa;
  let hpaTarget = extraState?.hpaTarget;
  if (hpaTarget === undefined) {
    const resolved = workloads
      .map((workload) => resolveWorkloadHpaConfigs(workload, workloads, []))
      .find((result) => result.configs.length > 0);
    hpaTarget = resolved?.configs[0].targetCPU;
  }

  const payload = {
    metrics: compactMonitorMetrics(metrics),
    deployments: workloads.map(d => ({
      id: d.id,
      label: d.data.label || d.id,
      replicas: d.data.replicas || 1,
      readyReplicas: countReadyReplicas(d, allNodes),
      type: d.type,
      hasHpa: Array.isArray(d.data?.hpas) && d.data.hpas.length > 0,
      hpas: d.data?.hpas,
    })),
    isSimulating: extraState?.isSimulating ?? true,
    isPaused: extraState?.isPaused ?? false,
    speed: extraState?.speed ?? 1,
    canStart,
    hasInternet: extraState?.hasInternet ?? false,
    hasHpa,
    hpaTarget: hpaTarget ?? HPA_DEFAULT_TARGET_CPU,
    timestamp: Date.now()
  };

  getMetricsChannel()?.postMessage({ type: 'METRICS_UPDATE', ...payload });

  const serialized = JSON.stringify(payload);
  const runtime = getRuntime();
  runtime?.EventsEmit?.('metrics-update', serialized);

  // Throttle backend Go snapshot caching to once per second during live simulation
  // or immediately when force/state change to prevent multi-megabyte IPC loopback echoes
  const shouldBroadcastBackendSnapshot =
    process.env.NODE_ENV === 'test' ||
    !isLive ||
    Boolean(extraState?.force) ||
    now - lastBackendSnapshotTimestamp >= 1000;

  if (shouldBroadcastBackendSnapshot) {
    lastBackendSnapshotTimestamp = now;
    void getBackendGateway().broadcastSimulationSnapshot(serialized);
  }
};

const ERROR_POD_STATUSES = new Set(['crashing', 'error', 'CrashLoopBackOff']);

/**
 * Reports an error as soon as it is visible in the system monitor: a red metric point
 * (OOM / CPU throttle) or a failed pod. No grace period and no speed-dependent delay, so
 * the caller can pause the simulation on the very tick the chart turns red.
 *
 * @param params Latest metrics and nodes from the current tick.
 * @returns true when at least one monitored error is present.
 */
export const hasMonitorError = (params: {
  metrics: Record<string, SimulationMetricPoint[]>;
  nodes: Node[];
}): boolean => {
  const { metrics, nodes } = params;
  // Ignore stale metric series from a previous run that are no longer on the canvas.
  const activeIds = new Set(nodes.flatMap(n => [n.id, n.parentId].filter(Boolean)) as string[]);
  for (const [workloadId, points] of Object.entries(metrics)) {
    if (!activeIds.has(workloadId)) continue;
    const last = points.at(-1);
    if (last?.isOOM || last?.isThrottled) return true;
  }
  return nodes.some(n => n.type === 'Pod' &&
    ERROR_POD_STATUSES.has(String((n.data as K8sNodeData).status)));
};

/**
 * Returns the centralized metrics broadcast channel.
 * @returns BroadcastChannel | null
 */
export const getMetricsChannel = (): BroadcastChannel | null => {
  if (metricsChannel === undefined) {
    metricsChannel = typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel('monitoring-data');
  }
  return metricsChannel;
};

/**
 * Sets or clears the centralized metrics broadcast channel for testing.
 * @param channel BroadcastChannel instance or null.
 */
export const setMetricsChannel = (channel: BroadcastChannel | null) => {
  metricsChannel = channel;
};
