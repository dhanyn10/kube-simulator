import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';
import { SimulationContext, updateNodeData } from './simulationTypes';
import { isInternetConnectionRed } from './simulationReachability';
import { calculateInternetWeightedTraffic } from './simulationTrafficWeight';

const canReachWorkload = (reachableNodes: Set<string>, depId: string, childPods?: Node[]): boolean => {
  if (reachableNodes.has(depId)) return true;
  const children = childPods || [];
  return children.some(child => reachableNodes.has(child.id));
};

/**
 * Returns `true` if the given node is a simulatable workload (`Pod`, `Deployment`, or `StatefulSet`).
 *
 * @param node - The React Flow node to check.
 * @returns `true` if the node is a workload.
 */
export const isSimulationWorkload = (node: Node): boolean =>
  node.type === 'Deployment' ||
  node.type === 'StatefulSet' ||
  node.type === 'ReplicaSet' ||
  (node.type === 'Pod' && !node.parentId && !node.data?.parentId);

/**
 * Counts the number of reachable workload nodes from traffic entrypoints in the simulation graph.
 *
 * @param nodes - All nodes in the cluster canvas.
 * @param edges - All edges in the cluster canvas.
 * @returns The count of reachable workload nodes.
 */
export const getReachableWorkloadCount = (
  internetNodeId: string,
  ctx: SimulationContext
): number => {
  const cached = ctx.reachableWorkloadCount?.get(internetNodeId);
  if (cached !== undefined) return cached;

  const reachableNodes = ctx.internetReachableMap?.get(internetNodeId);
  if (!reachableNodes || reachableNodes.size === 0) {
    ctx.reachableWorkloadCount?.set(internetNodeId, 1);
    return 1;
  }

  let candidateNodes = ctx.nodes;
  if (!candidateNodes || candidateNodes.length === 0) {
    candidateNodes = ctx.updatedNodes || [];
  }

  let count = 0;
  for (const n of candidateNodes) {
    if (isSimulationWorkload(n)) {
      const children = ctx.childPodMap?.get(n.id);
      if (canReachWorkload(reachableNodes, n.id, children)) {
        count++;
      }
    }
  }

  const result = Math.max(1, count);
  ctx.reachableWorkloadCount?.set(internetNodeId, result);
  return result;
};

const getInternetNodeTraffic = (
  node: Node,
  depId: string,
  children: Node[] | undefined,
  ctx: SimulationContext
): number => {
  const reachableNodes = ctx.internetReachableMap?.get(node.id);
  if (!reachableNodes) return 0;

  if (!canReachWorkload(reachableNodes, depId, children)) return 0;

  const nodeData = node.data as K8sNodeData;
  const runtime = ctx.runtimeStore?.get(node.id);
  const traffic =
    runtime?.currentWeightedTraffic ??
    runtime?.currentTraffic ??
    nodeData.currentWeightedTraffic ??
    nodeData.currentTraffic ??
    0;
  if (traffic <= 0) return 0;

  const reachableCount = getReachableWorkloadCount(node.id, ctx);
  return Math.round(traffic / reachableCount);
};

/**
 * Calculates total incoming web traffic reaching a workload from connected Internet nodes.
 * Distributes incoming traffic across reachable workloads (Kubernetes Ingress & Service load balancing).
 */
export const calculateIncomingTraffic = (dep: Node, ctx: SimulationContext): { traffic: number; hasChanges: boolean } => {
  if (!ctx.internetNodes || !ctx.internetReachableMap) return { traffic: 0, hasChanges: false };

  const children = ctx.childPodMap?.get(dep.id);
  let totalTraffic = 0;

  for (const node of ctx.internetNodes) {
    totalTraffic += getInternetNodeTraffic(node, dep.id, children, ctx);
  }

  return { traffic: totalTraffic, hasChanges: false };
};

interface ProfileMinutePoint {
  minute: number;
  val: number;
}

const parseProfileMinutePoints = (hourly: Record<string, number>): ProfileMinutePoint[] => {
  const points = Object.keys(hourly)
    .map((key) => {
      const [hour, minute] = key.split(':').map(Number);
      return { minute: (hour || 0) * 60 + (minute || 0), val: Number(hourly[key]) };
    })
    .sort((pointA, pointB) => pointA.minute - pointB.minute);

  if (points.length > 0 && !points.some((point) => point.minute === 1440)) {
    const firstPoint = points.find((point) => point.minute === 0) || points[0];
    points.push({ minute: 1440, val: firstPoint.val });
  }
  return points;
};

const findBoundingMinutePoints = (
  points: ProfileMinutePoint[],
  safeMinute: number
): { prev: ProfileMinutePoint; next: ProfileMinutePoint } => {
  let prev = points[0];
  let next = points.at(-1)!;

  for (const item of points) {
    if (item.minute <= safeMinute && item.minute >= prev.minute) {
      prev = item;
    }
    if (item.minute >= safeMinute && item.minute <= next.minute) {
      next = item;
    }
  }
  return { prev, next };
};

/**
 * Calculates linear interpolated traffic for a given minute index (0..1439).
 */
export const getInterpolatedProfileTraffic = (profile: any, minuteIndex: number): number => {
  if (!profile) return 1000;
  const safeMinute = ((Math.floor(minuteIndex) % 1440) + 1440) % 1440;

  const hourly = profile.hourly || profile.daily || {};
  const hourString = String(Math.floor(safeMinute / 60)).padStart(2, '0');
  const minuteString = String(safeMinute % 60).padStart(2, '0');
  const exactKey = `${hourString}:${minuteString}`;

  if (hourly[exactKey] !== undefined) {
    return hourly[exactKey];
  }

  const existingMinuteKeys = parseProfileMinutePoints(hourly);
  if (existingMinuteKeys.length === 0) return 1000;

  const { prev, next } = findBoundingMinutePoints(existingMinuteKeys, safeMinute);
  if (prev.minute === next.minute) {
    return prev.val;
  }

  const fraction = (safeMinute - prev.minute) / (next.minute - prev.minute);
  return Math.round(prev.val + fraction * (next.val - prev.val));
};

const hasInternetRuntimeChanged = (
  previous: ReturnType<NonNullable<SimulationContext['runtimeStore']>['get']>,
  next: {
    currentTraffic: number;
    currentTrafficWeight: number;
    currentWeightedTraffic: number;
    currentHourIndex: number;
    currentMinuteIndex: number;
    profileTicks: number;
  }
): boolean => {
  if (!previous) return true;
  return (
    previous.currentTraffic !== next.currentTraffic ||
    previous.currentTrafficWeight !== next.currentTrafficWeight ||
    previous.currentWeightedTraffic !== next.currentWeightedTraffic ||
    previous.currentHourIndex !== next.currentHourIndex ||
    previous.currentMinuteIndex !== next.currentMinuteIndex ||
    previous.profileTicks !== next.profileTicks
  );
};

/**
 * Smoothly adjusts current internet traffic towards target traffic setting.
 */
export const updateInternetTraffic = (internet: Node, ctx: SimulationContext) => {
  const internetData = internet.data as K8sNodeData;
  const runtime = ctx.runtimeStore?.get(internet.id);

  const state = ctx.get?.();
  const speed = state?.simulationSpeed || 1;

  // The profile models external demand, so its clock keeps advancing even while the
  // cluster has no ready endpoints. Only the delivered traffic is gated by isRed.
  const isRed = isInternetConnectionRed(internet, ctx);
  const prevProfileTicks = runtime?.profileTicks ?? internetData.profileTicks ?? 0;
  const currentProfileTicks = prevProfileTicks + 1;

  // Minute-level resolution across 1440 minutes in a 24-hour cycle
  const prevMinuteIndex =
    runtime?.currentMinuteIndex ??
    internetData.currentMinuteIndex ??
    ((runtime?.currentHourIndex ?? internetData.currentHourIndex ?? 0) * 60);
  const currentMinuteIndex = (prevMinuteIndex + 1) % 1440;
  const currentHourIndex = Math.floor(currentMinuteIndex / 60);

  let targetTraffic = internetData.traffic ?? 1000;
  if (internetData.connectionProfile) {
    targetTraffic = getInterpolatedProfileTraffic(internetData.connectionProfile, currentMinuteIndex);
  }

  const currentTraffic = runtime?.currentTraffic ?? internetData.currentTraffic ?? 0;
  let nextTraffic = currentTraffic;

  // Hold traffic at 0 during container initialization startup delay (ticks 1..3) or when connection is red
  if (ctx.ticks <= 3 || isRed) {
    nextTraffic = 0;
  } else if (internetData.connectionProfile) {
    nextTraffic = targetTraffic;
  } else {
    const step = 1000 * speed;
    if (currentTraffic < targetTraffic) {
      nextTraffic = Math.min(targetTraffic, currentTraffic + step);
    } else if (currentTraffic > targetTraffic) {
      nextTraffic = Math.max(targetTraffic, currentTraffic - step * 2);
    }
  }

  const weighted = calculateInternetWeightedTraffic(internet, nextTraffic);
  const nextRuntime = {
    currentTraffic: nextTraffic,
    currentTrafficWeight: weighted.weight,
    currentWeightedTraffic: weighted.weightedTraffic,
    currentHourIndex,
    currentMinuteIndex,
    profileTicks: currentProfileTicks
  };
  let hasChanges: boolean;
  if (ctx.runtimeStore) {
    const previous = ctx.runtimeStore.get(internet.id);
    ctx.runtimeStore.set(internet.id, nextRuntime);
    hasChanges = hasInternetRuntimeChanged(previous, nextRuntime);
  } else {
    hasChanges = updateNodeData(ctx, internet.id, nextRuntime);
  }
  return {
    traffic: nextTraffic,
    weight: weighted.weight,
    weightedTraffic: weighted.weightedTraffic,
    hasChanges,
  };
};
