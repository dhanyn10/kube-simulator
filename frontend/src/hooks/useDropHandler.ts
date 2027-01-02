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

const findRoleTargetNode = (
  roleCenter: { x: number; y: number },
  nodes: Node[],
  nodeMap: Map<string, LayoutNodeLike>,
  itemType?: K8sResourceType | null
): Node | undefined => {
  const candidates = nodes.filter((n) => {
    if (!isPositionInsideNode(roleCenter, n, nodeMap)) return false;
    if (itemType && WORKLOAD_ONLY_ATTACH_TYPES.has(itemType)) {
      return WORKLOAD_ATTACHMENT_TARGETS.has(n.type || '');
    }
    return true;
  });

  const sortedCandidates = [...candidates].sort((a, b) => {
    const sizeA = getNodeSize(a);
    const sizeB = getNodeSize(b);
    return sizeA.width * sizeA.height - sizeB.width * sizeB.height;
  });

  return sortedCandidates[0];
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

const ATTACH_TYPES = new Set<K8sResourceType>(['Role', 'ConfigMap', 'Secret', 'HPA', 'ResourceLimit']);

const ACCESSORY_TARGET_HINT: Partial<Record<K8sResourceType, string>> = {
  HPA: 'Deployment, StatefulSet, or ReplicaSet',
  ResourceLimit: 'Deployment, StatefulSet, or ReplicaSet',
};

const setHoveredNodes = (targetId: string | null): void => {
  useFlowStore.setState((state) => ({
    nodes: state.nodes.map((n) => ({ ...n, data: { ...n.data, isHovered: n.id === targetId } })),
  }));
};

const clearHover = (setHoveredDeploymentId: (id: string | null) => void): void => {
  setHoveredDeploymentId(null);
  useFlowStore.setState((state) => ({
    nodes: state.nodes.map((n) => (n.data?.isHovered ? { ...n, data: { ...n.data, isHovered: false } } : n)),
  }));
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
  target: Node | undefined,
  setHoveredDeploymentId: (id: string | null) => void
): void => {
  if (!target) {
    warnMissingAttachTarget(type);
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
  const target = findRoleTargetNode(position, nodes, nodeMap, 'VPA');
  if (target) {
    useFlowStore.setState({ vpaModalTargetNode: toTargetPayload(target) });
  } else {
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
        const targetNode = findRoleTargetNode(itemCenter, nodes, nodeMap, draggingSidebarItem);
        setHoveredDeploymentId(targetNode?.id || null);
        setHoveredNodes(targetNode?.id || null);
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
        const targetNode = findRoleTargetNode(position, nodes, nodeMap, type);
        handleAttachDrop(type, targetNode, setHoveredDeploymentId);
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
        useFlowStore.setState((state) => ({
          nodes: state.nodes.map((n) => (n.data?.isHovered ? { ...n, data: { ...n.data, isHovered: false } } : n)),
        }));
      }
    },
    [setHoveredDeploymentId]
  );

  return { onDragOver, onDragLeave, onDrop };
}
