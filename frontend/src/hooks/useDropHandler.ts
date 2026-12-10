import { useCallback } from 'react';
import { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import { POD_MIN_DIMENSIONS } from '@/lib/podSizing';
import { K8sResourceType } from '@/types';
import { hasUsableHpaResources } from '@/lib/resourceLimitHelpers';

const CENTER_OFFSETS: Record<K8sResourceType, { x: number; y: number }> = {
  Pod: { x: POD_MIN_DIMENSIONS.width / 2, y: POD_MIN_DIMENSIONS.height / 2 },
  Deployment: { x: 160, y: 80 },
  StatefulSet: { x: 160, y: 80 },
  Service: { x: 90, y: 60 },
  Namespace: { x: 300, y: 200 },
  Internet: { x: 90, y: 60 },
  Ingress: { x: 100, y: 60 },
  HPA: { x: 90, y: 70 },
  VPA: { x: 90, y: 70 },
  ResourceLimit: { x: 90, y: 70 },
  PVC: { x: 90, y: 60 },
  ConfigMap: { x: 80, y: 50 },
  Secret: { x: 80, y: 50 },
  Role: { x: 80, y: 50 },
  IAM: { x: 80, y: 50 },
  Worker: { x: 90, y: 60 },
};

const isChildTypeAllowed = (nodeType: string | undefined, childType: K8sResourceType): boolean => {
  if (childType === 'Pod') return nodeType === 'Deployment' || nodeType === 'StatefulSet' || nodeType === 'Namespace';
  if (['Deployment', 'StatefulSet', 'Service', 'Internet', 'Ingress', 'HPA', 'VPA', 'ResourceLimit', 'Role', 'ConfigMap', 'Secret'].includes(childType)) return nodeType === 'Namespace';
  return false;
};

const isPositionInsideNode = (position: { x: number; y: number }, n: Node, nodes: Node[]): boolean => {
  const w = n.width || n.measured?.width || (n.type === 'Deployment' || n.type === 'StatefulSet' ? 320 : 600);
  const h = n.height || n.measured?.height || (n.type === 'Deployment' || n.type === 'StatefulSet' ? 160 : 400);

  let absX = n.position.x;
  let absY = n.position.y;
  const parent = n.parentId ? nodes.find((p) => p.id === n.parentId) : undefined;
  if (parent) {
    absX += parent.position.x;
    absY += parent.position.y;
  }

  return position.x >= absX && position.x <= absX + w && position.y >= absY && position.y <= absY + h;
};

// HPA can only scale controllers that own a pod template, not a bare Pod.
const WORKLOAD_ATTACHMENT_TARGETS = new Set(['Deployment', 'StatefulSet', 'ReplicaSet']);

const findRoleTargetNode = (
  roleCenter: { x: number; y: number },
  nodes: Node[],
  itemType?: K8sResourceType | null
): Node | undefined => {
  const candidates = nodes.filter((n) => {
    if (!isPositionInsideNode(roleCenter, n, nodes)) return false;
    if (itemType === 'HPA' || itemType === 'VPA') {
      return WORKLOAD_ATTACHMENT_TARGETS.has(n.type || '');
    }
    return true;
  });

  const sortedCandidates = [...candidates].sort((a, b) => {
    const areaA = (a.width || a.measured?.width || 200) * (a.height || a.measured?.height || 100);
    const areaB = (b.width || b.measured?.width || 200) * (b.height || b.measured?.height || 100);
    return areaA - areaB;
  });

  return sortedCandidates[0];
};

const computeFinalDropPosition = (
  centeredPosition: { x: number; y: number },
  targetContainer: Node | undefined,
  nodes: Node[]
): { x: number; y: number } => {
  if (!targetContainer) return centeredPosition;

  let absX = targetContainer.position.x;
  let absY = targetContainer.position.y;
  const p = targetContainer.parentId ? nodes.find((n) => n.id === targetContainer.parentId) : undefined;
  if (p) {
    absX += p.position.x;
    absY += p.position.y;
  }
  return { x: centeredPosition.x - absX, y: centeredPosition.y - absY };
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
    default:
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
  setHoveredDeploymentId: (id: string | null) => void,
  addNode: (type: K8sResourceType, position?: { x: number; y: number }) => void
): void => {
  const target = findRoleTargetNode(position, nodes, 'VPA');
  if (target) {
    useFlowStore.setState({ vpaModalTargetNode: toTargetPayload(target) });
  } else {
    const offset = CENTER_OFFSETS.VPA;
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
    (clientX: number, clientY: number, childType: K8sResourceType): Node | undefined => {
      const position = screenToFlowPosition({ x: clientX, y: clientY });
      const candidates = nodes.filter((n) => isChildTypeAllowed(n.type, childType));

      const sorted = [...candidates].sort(
        (a, b) => (a.width || 0) * (a.height || 0) - (b.width || 0) * (b.height || 0)
      );

      return sorted.find((n) => isPositionInsideNode(position, n, nodes));
    },
    [nodes, screenToFlowPosition]
  );

  const onDragOver = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';

      if (!draggingSidebarItem) return;

      const isAccessoryDrag = draggingSidebarItem === 'VPA' || ATTACH_TYPES.has(draggingSidebarItem);

      if (isAccessoryDrag) {
        const itemCenter = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        const targetNode = findRoleTargetNode(itemCenter, nodes, draggingSidebarItem);
        setHoveredDeploymentId(targetNode?.id || null);
        setHoveredNodes(targetNode?.id || null);
        return;
      }

      const target = getTargetContainer(event.clientX, event.clientY, draggingSidebarItem);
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

      // VPA attaches when dropped on a workload, otherwise it becomes a standalone node.
      if (type === 'VPA') {
        handleVpaDrop(position, nodes, setHoveredDeploymentId, addNode);
        return;
      }

      // Role, ConfigMap, Secret, HPA, or ResourceLimit drop onto an existing card.
      if (ATTACH_TYPES.has(type)) {
        const targetNode = findRoleTargetNode(position, nodes, type);
        handleAttachDrop(type, targetNode, setHoveredDeploymentId);
        return;
      }

      const offset = CENTER_OFFSETS[type] || { x: 0, y: 0 };
      const centeredPosition = { x: position.x - offset.x, y: position.y - offset.y };
      const targetContainer = getTargetContainer(event.clientX, event.clientY, type);
      const finalPosition = computeFinalDropPosition(centeredPosition, targetContainer, nodes);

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
