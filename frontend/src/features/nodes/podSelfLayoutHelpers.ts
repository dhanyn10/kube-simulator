import { useEffect } from 'react';
import { Node } from '@xyflow/react';
import { useShallow } from 'zustand/react/shallow';
import { useFlowStore } from '@/store';
import { isChildPodOf, syncDeployment } from '@/store/nodeHelpers';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';
import { getPodMinimumSize } from '@/features/canvas/podSizing';
import { K8sNodeData } from '@/types';
import type { FlowState } from '@/store/types';

const WORKLOAD_CONTROLLERS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

// Map to debounce simultaneous auto-adjustments for the same workload controller
const lastAdjustmentTimestamp = new Map<string, number>();

/**
 * Calculates effective bounding box for a Pod node.
 *
 * @param pod - Pod canvas node
 * @returns Bounding box with x, y, width, and height
 */
export const getPodEffectiveBounds = (pod: Node): { x: number; y: number; width: number; height: number } => {
  const data = (pod.data as unknown as K8sNodeData) || {};
  const minSize = getPodMinimumSize(data);
  const width = pod.width || pod.measured?.width || minSize.width;
  const height = pod.height || pod.measured?.height || minSize.height;
  return {
    x: pod.position.x,
    y: pod.position.y,
    width,
    height,
  };
};

/**
 * Evaluates whether two sibling pod canvas nodes are overlapping or stacked.
 *
 * @param podA - First sibling pod node
 * @param podB - Second sibling pod node
 * @returns Boolean indicating collision or stacking
 */
export const isPodOverlappingWithSibling = (podA: Node, podB: Node): boolean => {
  if (podA.id === podB.id) return false;
  const bA = getPodEffectiveBounds(podA);
  const bB = getPodEffectiveBounds(podB);

  // 1. Exact or near-identical coordinates (e.g., stacked at {x: 25, y: 80})
  const isNearlySamePos = Math.abs(bA.x - bB.x) < 5 && Math.abs(bA.y - bB.y) < 5;
  if (isNearlySamePos) return true;

  // 2. 2D Bounding Box AABB intersection
  return (
    bA.x < bB.x + bB.width - 4 &&
    bA.x + bA.width > bB.x + 4 &&
    bA.y < bB.y + bB.height - 4 &&
    bA.y + bA.height > bB.y + 4
  );
};

/**
 * Checks whether a given Pod node is inside a workload controller and overlapping with any sibling Pod.
 *
 * @param podId - Canvas node ID of the target Pod
 * @param allNodes - Array of all active canvas nodes
 * @returns Object with boolean `hasOverlap` flag and `parentNode` reference
 */
export const checkPodOverlapWithSiblings = (
  podId: string,
  allNodes: Node[]
): { hasOverlap: boolean; parentNode: Node | null } => {
  const nodeIndex = getNodeGraphIndex(allNodes);
  const currentPod = nodeIndex.getById(podId);
  if (currentPod?.type !== 'Pod') {
    return { hasOverlap: false, parentNode: null };
  }

  const parentId = currentPod.parentId ?? (currentPod.data as any)?.parentId;
  if (!parentId) {
    return { hasOverlap: false, parentNode: null };
  }

  const parentNode = nodeIndex.getById(String(parentId));
  if (!WORKLOAD_CONTROLLERS.has(parentNode?.type ?? '')) {
    return { hasOverlap: false, parentNode: null };
  }

  const siblingPods = nodeIndex
    .getChildren(String(parentId))
    .filter((n) => n.id !== podId && n.type === 'Pod');
  const hasOverlap = siblingPods.some((sibling) => isPodOverlappingWithSibling(currentPod, sibling));

  return { hasOverlap, parentNode: parentNode ?? null };
};

/**
 * Performs immediate Yoga layout auto-adjustment on a workload controller and its child pods.
 *
 * @param parentNode - Workload controller node (Deployment, ReplicaSet, StatefulSet)
 * @param get - FlowStore state getter
 * @param set - FlowStore state setter
 * @returns Boolean indicating whether layout updates were applied
 */
export const autoAdjustWorkloadPodLayout = (
  parentNode: Node,
  get: () => FlowState,
  set: (patch: Partial<FlowState>) => void
): boolean => {
  const state = get();
  if (state.draggedNodeId) return false;

  const now = Date.now();
  const lastTime = lastAdjustmentTimestamp.get(parentNode.id) || 0;
  if (now - lastTime < 50) return false;
  lastAdjustmentTimestamp.set(parentNode.id, now);

  const currentNodes = state.nodes;
  const { updatedDeployment, laidOut } = syncDeployment(parentNode, currentNodes, 0, get);

  // Check if positions actually changed
  const hasPositionChanged = laidOut.some((laidPod) => {
    const existing = currentNodes.find((n) => n.id === laidPod.id);
    if (!existing) return true;
    return (
      Math.abs(existing.position.x - laidPod.position.x) > 1 ||
      Math.abs(existing.position.y - laidPod.position.y) > 1
    );
  });

  if (!hasPositionChanged) return false;

  const others = currentNodes.filter((n) => n.id !== parentNode.id && !isChildPodOf(n, parentNode.id));
  const nextNodes = [...others, updatedDeployment, ...laidOut];

  set({ nodes: nextNodes });
  return true;
};

const WORKLOAD_CONTROLLER_TYPES = ['Deployment', 'StatefulSet', 'ReplicaSet'] as const;
const OVERLAP_PARENT_DELIMITER = '\u0000';

/** Returns true when any pair of sibling Pods overlaps inside the same controller. */
const hasOverlappingSiblingPods = (pods: readonly Node[]): boolean => {
  for (let i = 0; i < pods.length; i++) {
    for (let j = i + 1; j < pods.length; j++) {
      if (isPodOverlappingWithSibling(pods[i], pods[j])) return true;
    }
  }
  return false;
};

/** Lists workload controller IDs that currently have overlapping child Pods. */
export const findOverlappingWorkloadParentIds = (nodes: Node[]): string[] => {
  const nodeIndex = getNodeGraphIndex(nodes);
  const parentIds: string[] = [];
  for (const controllerType of WORKLOAD_CONTROLLER_TYPES) {
    for (const controller of nodeIndex.getByType(controllerType)) {
      const childPods = nodeIndex.getChildren(controller.id).filter((node) => node.type === 'Pod');
      if (childPods.length > 1 && hasOverlappingSiblingPods(childPods)) {
        parentIds.push(controller.id);
      }
    }
  }
  return parentIds;
};

/**
 * Canvas-level overlap auto-correction: one effect for all workload controllers
 * instead of one effect per Pod card.
 */
export const useCanvasPodOverlapAutoCorrection = () => {
  const overlappingParentKey = useFlowStore((state) => {
    if (state.draggedNodeId) return '';
    return findOverlappingWorkloadParentIds(state.nodes).join(OVERLAP_PARENT_DELIMITER);
  });

  useEffect(() => {
    if (!overlappingParentKey) return;
    const parentIds = overlappingParentKey.split(OVERLAP_PARENT_DELIMITER);
    for (const parentId of parentIds) {
      const state = useFlowStore.getState();
      if (state.draggedNodeId) return;
      const parentNode = getNodeGraphIndex(state.nodes).getById(parentId);
      if (parentNode) {
        autoAdjustWorkloadPodLayout(
          parentNode,
          () => useFlowStore.getState(),
          (patch) => useFlowStore.setState(patch)
        );
      }
    }
  }, [overlappingParentKey]);
};

/**
 * Legacy per-Pod overlap hook. Prefer `useCanvasPodOverlapAutoCorrection` at canvas
 * level so only one effect handles every workload controller.
 *
 * @param podId - Canvas node ID of the Pod
 */
export const usePodOverlapAutoCorrection = (podId: string) => {
  const draggedNodeId = useFlowStore((state) => state.draggedNodeId);
  const { hasOverlap, parentId } = useFlowStore(
    useShallow((state) => {
      const overlap = checkPodOverlapWithSiblings(podId, state.nodes);
      return {
        hasOverlap: overlap.hasOverlap,
        parentId: overlap.parentNode?.id ?? null,
      };
    })
  );

  useEffect(() => {
    if (draggedNodeId || !hasOverlap || !parentId) return;

    const parentNode = getNodeGraphIndex(useFlowStore.getState().nodes).getById(parentId);
    if (parentNode) {
      autoAdjustWorkloadPodLayout(
        parentNode,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
    }
  }, [podId, hasOverlap, parentId, draggedNodeId]);
};
