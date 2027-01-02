import { useCallback } from 'react';
import { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import { K8sResourceType } from '@/types';
import { hasUsableHpaResources } from '@/domain/k8s/resourceLimitHelpers';
import {
  createNodeMap,
  getAbsoluteNodePosition,
  getNodeCenterOffset,
  getNodeSize,
  LayoutNodeLike,
} from '@/features/canvas';

const isChildTypeAllowed = (nodeType: string | undefined, childType: K8sResourceType): boolean => {
  if (childType === 'Pod') return nodeType === 'Deployment' || nodeType === 'StatefulSet' || nodeType === 'Namespace';
  if (['Deployment', 'StatefulSet', 'Service', 'Internet', 'Ingress', 'HPA', 'VPA', 'ResourceLimit', 'Role', 'ConfigMap', 'Secret'].includes(childType)) return nodeType === 'Namespace';
  return false;
};

const isPositionInsideNode = (
  position: { x: number; y: number },
  n: Node,
  nodeMap: Map<string, LayoutNodeLike>
): boolean => {
  const absolutePosition = getAbsoluteNodePosition(n, nodeMap);
  const { width, height } = getNodeSize(n);

  return (
    position.x >= absolutePosition.x &&
    position.x <= absolutePosition.x + width &&
    position.y >= absolutePosition.y &&
    position.y <= absolutePosition.y + height
  );
};

// HPA/VPA and ResourceLimit only apply to controller workloads in manifests.
const WORKLOAD_ATTACHMENT_TARGETS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);
const WORKLOAD_ONLY_ATTACH_TYPES = new Set(['HPA', 'VPA', 'ResourceLimit']);
const ATTACH_TYPES = new Set<K8sResourceType>(['Role', 'ConfigMap', 'Secret', 'HPA', 'ResourceLimit']);

type DropFeedback = 'valid' | 'invalid';

interface AttachmentDropResolution {
  targetNode?: Node;
  feedbackNode?: Node;
  feedback?: DropFeedback;
}

const getParentId = (node: Node): string | undefined => {
  const parentId = node.parentId || node.data?.parentId;
  return parentId ? String(parentId) : undefined;
};

const isNonNamespaceChildPod = (node: Node, nodeMap: Map<string, LayoutNodeLike>): boolean => {
  if (node.type !== 'Pod') return false;
  const parentId = getParentId(node);
  if (!parentId) return false;
  return nodeMap.get(parentId)?.type !== 'Namespace';
};

const isCompatibleAttachmentTarget = (
  itemType: K8sResourceType | null | undefined,
  node: Node,
  nodeMap: Map<string, LayoutNodeLike>
): boolean => {
  if (!itemType) return false;
  if (WORKLOAD_ONLY_ATTACH_TYPES.has(itemType)) {
    return WORKLOAD_ATTACHMENT_TARGETS.has(node.type || '');
  }
  if (itemType === 'Role' || itemType === 'ConfigMap' || itemType === 'Secret') {
    if (node.type === 'Namespace') return false;
    return !isNonNamespaceChildPod(node, nodeMap);
  }
  return true;
};

const getInnermostNodeAtPosition = (
  position: { x: number; y: number },
  nodes: Node[],
  nodeMap: Map<string, LayoutNodeLike>
): Node | undefined => {
  let innermost: Node | undefined;
  let smallestArea = Number.POSITIVE_INFINITY;
  for (const node of nodes) {
    if (!isPositionInsideNode(position, node, nodeMap)) continue;
    const { width, height } = getNodeSize(node);
    const area = width * height;
    if (area < smallestArea) {
      smallestArea = area;
      innermost = node;
    }
  }
  return innermost;
};

const resolveAttachmentDrop = (
  position: { x: number; y: number },
  nodes: Node[],
  nodeMap: Map<string, LayoutNodeLike>,
  itemType: K8sResourceType | null | undefined
): AttachmentDropResolution => {
  const innermost = getInnermostNodeAtPosition(position, nodes, nodeMap);
  if (!innermost) return {};
  if (isCompatibleAttachmentTarget(itemType, innermost, nodeMap)) {
    return { targetNode: innermost, feedbackNode: innermost, feedback: 'valid' };
  }
  return { feedbackNode: innermost, feedback: 'invalid' };
};

const clearNodeDragClasses = (state: any) => {
  let changed = false;
  const nodes = state.nodes.map((node: Node) => {
    if (!node.data?.isHovered && !node.data?.dropFeedback) return node;
    changed = true;
    return { ...node, data: { ...node.data, isHovered: false, dropFeedback: undefined } };
  });
  return changed ? { nodes } : state;
};

const setHoveredNodes = (targetId: string | null): void => {
  useFlowStore.setState((state) => {
    let changed = false;
    const nodes = state.nodes.map((n) => {
      const nextHovered = n.id === targetId;
      if (Boolean(n.data?.isHovered) === nextHovered && n.data?.dropFeedback === undefined) return n;
      changed = true;
      return { ...n, data: { ...n.data, isHovered: nextHovered, dropFeedback: undefined } };
    });
    return changed ? { nodes } : state;
  });
};

const setDropFeedback = (targetId: string | null, feedback: DropFeedback | null): void => {
  useFlowStore.setState((state) => {
    let changed = false;
    const nodes = state.nodes.map((n) => {
      const isTarget = Boolean(targetId) && n.id === targetId;
      const nextFeedback = isTarget && feedback ? feedback : undefined;
      const nextHovered = isTarget && feedback === 'valid';
      if (n.data?.dropFeedback === nextFeedback && Boolean(n.data?.isHovered) === nextHovered) return n;
      changed = true;
      return { ...n, data: { ...n.data, isHovered: nextHovered, dropFeedback: nextFeedback } };
    });
    return changed ? { nodes } : state;
  });
};

const computeFinalDropPosition = (
  centeredPosition: { x: number; y: number },
  targetContainer: Node | undefined,
  nodeMap: Map<string, LayoutNodeLike>
): { x: number; y: number } => {
  if (!targetContainer) return centeredPosition;

  const absoluteTarget = getAbsoluteNodePosition(targetContainer, nodeMap);
  return { x: centeredPosition.x - absoluteTarget.x, y: centeredPosition.y - absoluteTarget.y };
};

const ACCESSORY_TARGET_HINT: Partial<Record<K8sResourceType, string>> = {
  HPA: 'Deployment, StatefulSet, or ReplicaSet',
  ResourceLimit: 'Deployment, StatefulSet, or ReplicaSet',
};

const clearHover = (setHoveredDeploymentId: (id: string | null) => void): void => {
  setHoveredDeploymentId(null);
  useFlowStore.setState((state) => clearNodeDragClasses(state));
};

const toTargetPayload = (target: Node) => ({
  id: target.id,
  label: String(target.data?.label || target.id),
});

const openAttachModal = (type: K8sResourceType, target: Node): void => {
  const payload = toTargetPayload(target);
  switch (type) {
    case 'Role':
      useFlowStore.setState({ roleModalTargetNode: payload });
      break;
    case 'ConfigMap':
      useFlowStore.setState({ configMapModalTargetNode: payload });
      break;
    case 'Secret':
      useFlowStore.setState({ secretModalTargetNode: payload });
      break;
    case 'ResourceLimit':
      useFlowStore.setState({ resourceLimitModalTargetNode: payload });
      break;
    case 'HPA':
      useFlowStore.setState({ hpaModalTargetNode: payload });
      break;
  }
};

const hasHpaResources = (target: Node): boolean =>
  hasUsableHpaResources(target.data, useFlowStore.getState().savedResourceLimits);

const warnMissingAttachTarget = (type: K8sResourceType): void => {
  const targetCardText = ACCESSORY_TARGET_HINT[type] ?? 'Deployment, Pod, Service';
  useFlowStore.getState().addLog(
    'warn',
    `[Canvas Action] ${type} must be dropped onto an existing card (e.g. ${targetCardText}) to attach ${type.toLowerCase()}s!`,
    'UI'
  );
};

const warnHpaPrerequisite = (target: Node): void => {
  const label = target.data?.label || target.id;
  useFlowStore.getState().addLog(
    'error',
    `[HPA Prerequisite] Cannot attach HPA to ${label}. A CPU request is required on the target workload before attaching HPA.`,
    'UI'
  );
};

const handleAttachDrop = (
  type: K8sResourceType,
  resolution: AttachmentDropResolution,
  setHoveredDeploymentId: (id: string | null) => void
): void => {
  const target = resolution.targetNode;
  if (!target) {
    if (resolution.feedback !== 'invalid') {
      warnMissingAttachTarget(type);
    }
  } else if (type === 'HPA' && !hasHpaResources(target)) {
    warnHpaPrerequisite(target);
  } else {
    openAttachModal(type, target);
  }
  clearHover(setHoveredDeploymentId);
};

const handleVpaDrop = (
  position: { x: number; y: number },
  nodes: Node[],
  nodeMap: Map<string, LayoutNodeLike>,
  setHoveredDeploymentId: (id: string | null) => void,
  addNode: (type: K8sResourceType, position?: { x: number; y: number }) => void
): void => {
  const resolution = resolveAttachmentDrop(position, nodes, nodeMap, 'VPA');
  if (resolution.targetNode) {
    useFlowStore.setState({ vpaModalTargetNode: toTargetPayload(resolution.targetNode) });
  } else if (resolution.feedback !== 'invalid') {
    const offset = getNodeCenterOffset('VPA');
    addNode('VPA', { x: position.x - offset.x, y: position.y - offset.y });
  }
  clearHover(setHoveredDeploymentId);
};

/** Hook handling drag-and-drop creation of nodes on the canvas. */
export function useDropHandler(screenToFlowPosition: (pos: { x: number; y: number }) => { x: number; y: number }) {
  const nodes = useFlowStore((state) => state.nodes);
  const addNode = useFlowStore((state) => state.addNode);
  const setHoveredDeploymentId = useFlowStore((state) => state.setHoveredDeploymentId);
  const draggingSidebarItem = useFlowStore((state) => state.draggingSidebarItem);

  const getTargetContainer = useCallback(
    (
      clientX: number,
      clientY: number,
      childType: K8sResourceType,
      nodeMap: Map<string, LayoutNodeLike>
    ): Node | undefined => {
      const position = screenToFlowPosition({ x: clientX, y: clientY });
      const candidates = nodes.filter((n) => isChildTypeAllowed(n.type, childType));

      const sorted = [...candidates].sort((a, b) => {
        const sizeA = getNodeSize(a);
        const sizeB = getNodeSize(b);
        return sizeA.width * sizeA.height - sizeB.width * sizeB.height;
      });

      return sorted.find((n) => isPositionInsideNode(position, n, nodeMap));
    },
    [nodes, screenToFlowPosition]
  );

  const onDragOver = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';

      if (!draggingSidebarItem) return;

      const nodeMap = createNodeMap(nodes);
      const isAccessoryDrag = draggingSidebarItem === 'VPA' || ATTACH_TYPES.has(draggingSidebarItem);

      if (isAccessoryDrag) {
        const itemCenter = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        const resolution = resolveAttachmentDrop(itemCenter, nodes, nodeMap, draggingSidebarItem);
        setDropFeedback(resolution.feedbackNode?.id ?? null, resolution.feedback ?? null);
        setHoveredDeploymentId(resolution.targetNode?.id || null);
        if (resolution.feedback === 'invalid') {
          event.dataTransfer.dropEffect = 'none';
        }
        return;
      }

      const target = getTargetContainer(event.clientX, event.clientY, draggingSidebarItem, nodeMap);
      setHoveredDeploymentId(target?.id || null);
      setHoveredNodes(target?.id || null);
    },
    [getTargetContainer, setHoveredDeploymentId, draggingSidebarItem, screenToFlowPosition, nodes]
  );

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData('application/reactflow') as K8sResourceType;
      if (!type) return;

      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const nodeMap = createNodeMap(nodes);

      // VPA attaches when dropped on a workload, otherwise it becomes a standalone node.
      if (type === 'VPA') {
        handleVpaDrop(position, nodes, nodeMap, setHoveredDeploymentId, addNode);
        return;
      }

      // Role, ConfigMap, Secret, HPA, or ResourceLimit drop onto an existing card.
      if (ATTACH_TYPES.has(type)) {
        const resolution = resolveAttachmentDrop(position, nodes, nodeMap, type);
        handleAttachDrop(type, resolution, setHoveredDeploymentId);
        return;
      }

      const offset = getNodeCenterOffset(type);
      const centeredPosition = { x: position.x - offset.x, y: position.y - offset.y };
      const targetContainer = getTargetContainer(event.clientX, event.clientY, type, nodeMap);
      const finalPosition = computeFinalDropPosition(centeredPosition, targetContainer, nodeMap);

      clearHover(setHoveredDeploymentId);
      addNode(type, finalPosition, targetContainer?.id);
    },
    [screenToFlowPosition, addNode, getTargetContainer, setHoveredDeploymentId, nodes]
  );

  const onDragLeave = useCallback(
    (event: React.DragEvent) => {
      if (event.currentTarget && !event.currentTarget.contains(event.relatedTarget as unknown as globalThis.Node)) {
        setHoveredDeploymentId(null);
        useFlowStore.setState((state) => clearNodeDragClasses(state));
      }
    },
    [setHoveredDeploymentId]
  );

  return { onDragOver, onDragLeave, onDrop };
}
