import { Node } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { 
  getNodeData, 
  syncPodsInDeployment, 
  resolveGlobalCollisions
} from '@/features/canvas/helpers';
import { getPodMinimumSize } from '@/features/canvas/podSizing';
import { migrateNodeResourceLimitData } from '@/domain/k8s/resourceLimitItems';
import { syncWorkloadMetadata, getInitialData, createNodeHandlers, ensureUniqueResourceName } from '@/features/nodes/nodeUtils';
import { calculateDeploymentLayoutWithYoga, calculateCardLayoutWithYoga } from '@/features/canvas/deploymentYogaLayout';

/** Attaches node mutation handlers to node data for inline editing. */
export const attachHandlers = createNodeHandlers;

/** Checks whether a node is a child pod of the given parent workload. */
export const isChildPodOf = (node: Node, containerId: string): boolean => {
  if (node.type !== 'Pod') return false;
  const parentId = node.parentId ?? (node.data as any)?.parentId;
  return parentId !== undefined && String(parentId) === String(containerId);
};

const migrateLegacySecrets = (nodes: any[]) => {
  nodes.forEach((node) => {
    if (node.type === 'Secret' && node.data?.configData && Array.isArray(node.data.configData)) {
      const parentId = node.parentId;
      const targetNode = parentId ? nodes.find(n => n.id === parentId) : null;
      if (targetNode) {
        const legacySecretItem = {
          id: node.id,
          name: node.data.label || node.id,
          type: 'Opaque',
          secretData: node.data.configData,
        };
        const existing = targetNode.data.secrets || [];
        if (!existing.some((s: any) => s.id === legacySecretItem.id)) {
          targetNode.data.secrets = [...existing, legacySecretItem];
        }
      }
    }
  });
};

const ORPHAN_ATTACHMENT_KEYS = [
  'roles',
  'roleBindings',
  'configMaps',
  'secrets',
  'hpas',
  'vpas',
  'resourceLimits',
] as const;

const asAttachmentKeyPart = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
};

const mergeAttachedItems = (existing: unknown, incoming: unknown[]): unknown[] => {
  const result: unknown[] = [];
  const seen = new Set<string>();
  for (const item of [...(Array.isArray(existing) ? existing : []), ...incoming]) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const key = asAttachmentKeyPart(record.id) || asAttachmentKeyPart(record.name);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    result.push(item);
  }
  return result;
};

interface OrphanAttachmentResolution {
  readonly isOrphan: boolean;
  readonly target: Record<string, any> | null;
}

const resolveOrphanAttachmentTarget = (
  node: any,
  nodeMap: Map<string, any>
): OrphanAttachmentResolution => {
  if (!node?.data) return { isOrphan: false, target: null };
  if (node.type === 'Namespace') return { isOrphan: true, target: null };

  const parentId = node.parentId ? String(node.parentId) : undefined;
  if (!parentId) return { isOrphan: false, target: null };
  const parent = nodeMap.get(parentId);
  if (node.type !== 'Pod' || parent?.type === 'Namespace') return { isOrphan: false, target: null };

  const isController = Boolean(parent && ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(parent.type || ''));
  return { isOrphan: true, target: isController ? parent : null };
};

const takeNodeAttachmentItems = (node: any, key: string): any[] | null => {
  const items = node.data?.[key];
  if (!Array.isArray(items) || items.length === 0) return null;
  delete node.data[key];
  return items;
};

/** Moves/clears legacy attachments that manifest export skips (Namespace and controller child Pods). */
const cleanupOrphanAttachments = (nodes: any[]): void => {
  const nodeMap = new Map<string, any>(nodes.filter((n) => n?.id !== undefined).map((n) => [String(n.id), n]));

  for (const node of nodes) {
    const { isOrphan, target } = resolveOrphanAttachmentTarget(node, nodeMap);
    if (!isOrphan) continue;

    for (const key of ORPHAN_ATTACHMENT_KEYS) {
      const items = takeNodeAttachmentItems(node, key);
      if (!items || !target) continue;
      target.data = target.data || {};
      target.data[key] = mergeAttachedItems(target.data[key], items);
    }
  }
};

const layoutWorkloadContainers = (nodes: any[], get: () => FlowState): any[] => {
  const workloads = nodes.filter(n => n.type === 'Deployment' || n.type === 'StatefulSet' || n.type === 'ReplicaSet');
  if (workloads.length === 0) return nodes;

  // Group child Pods once instead of scanning every node per workload.
  const childPodsByParent = new Map<string, any[]>();
  for (const node of nodes) {
    if (node.type !== 'Pod') continue;
    const parentId = node.parentId ?? node.data?.parentId;
    if (parentId === undefined) continue;
    const key = String(parentId);
    const bucket = childPodsByParent.get(key);
    if (bucket) bucket.push(node);
    else childPodsByParent.set(key, [node]);
  }

  const workloadIds = new Set(workloads.map(dept => String(dept.id)));
  const updatedByWorkloadId = new Map<string, any>();
  const laidOutPods: any[] = [];

  for (const dept of workloads) {
    const childPods = childPodsByParent.get(String(dept.id)) || [];
    const deptWithReplicas = {
      ...dept,
      data: {
        ...dept.data,
        replicas: childPods.length > 0 ? Math.max(dept.data?.replicas || 0, childPods.length) : (dept.data?.replicas || 0)
      }
    };
    const { updatedDeployment, laidOut } = syncDeployment(deptWithReplicas, nodes, 0, get);
    updatedByWorkloadId.set(String(dept.id), updatedDeployment);
    laidOutPods.push(...laidOut);
  }

  const baseNodes = nodes.filter((node) => {
    if (node.type !== 'Pod') return true;
    const parentId = node.parentId ?? node.data?.parentId;
    return parentId === undefined || !workloadIds.has(String(parentId));
  }).map((node) => updatedByWorkloadId.get(String(node.id)) ?? node);

  return [...baseNodes, ...laidOutPods];
};

const normalizeHydratedNodeNames = (nodes: any[]): any[] => {
  const normalizedById = new Map<string, any>();
  const accepted: any[] = [];
  const allNodeMap = new Map<string, any>(nodes.filter((n) => n?.id !== undefined).map((n) => [String(n.id), n]));

  const normalizeOne = (node: any): any => {
    if (!node?.type || !node?.data) {
      accepted.push(node);
      return node;
    }
    const parentId = node.parentId ? String(node.parentId) : undefined;
    const rawName = String(node.data.baseName || node.data.label || '');
    if (!rawName) {
      accepted.push(node);
      return node;
    }

    const uniqueName = ensureUniqueResourceName(rawName, node.type, parentId, accepted, node.id);
    const nextNode = uniqueName && uniqueName !== node.data.label
      ? {
          ...node,
          data: {
            ...node.data,
            label: uniqueName,
            ...(node.data.baseName !== undefined ? { baseName: uniqueName } : {}),
          },
        }
      : node;
    accepted.push(nextNode);
    normalizedById.set(String(node.id), nextNode);
    return nextNode;
  };

  for (const node of nodes) {
    if (node?.type === 'Namespace') normalizeOne(node);
  }

  for (const node of nodes) {
    if (!node || node.type === 'Namespace') continue;
    const parentId = node.parentId ? String(node.parentId) : undefined;
    const parentNode = parentId ? allNodeMap.get(parentId) : undefined;
    const isControllerChildPod = node.type === 'Pod' && parentId && parentNode?.type !== 'Namespace';
    if (isControllerChildPod) {
      accepted.push(node);
      normalizedById.set(String(node.id), node);
      continue;
    }
    normalizeOne(node);
  }

  return nodes.map((node) => normalizedById.get(String(node?.id)) ?? node);
};

/** Restores runtime handlers and derived fields on persisted nodes. */
export const hydrateNodes = (nodes: any[], get: () => FlowState): any[] => {
  const preparedNodes = normalizeHydratedNodeNames(nodes.map(n => ({ ...n, data: { ...n.data } })));
  migrateLegacySecrets(preparedNodes);
  cleanupOrphanAttachments(preparedNodes);

  const hydrated = preparedNodes.map(node => {
    const handlers = attachHandlers(node.id, get);
    
    const defaultInitialData = getInitialData(node.type, node.id, get);
    const displaySettings = {
      ...defaultInitialData.displaySettings,
      ...node.data.displaySettings
    };
    const yamlSettings = {
      ...defaultInitialData.yamlSettings,
      ...node.data.yamlSettings
    };

    const baseData = syncWorkloadMetadata(node.type, {
      ...defaultInitialData,
      ...node.data,
      displaySettings,
      yamlSettings
    });
    const migrationPatch = migrateNodeResourceLimitData(baseData);
    const data = migrationPatch ? { ...baseData, ...migrationPatch } : baseData;

    const isContainer = ['Namespace', 'Deployment', 'StatefulSet', 'ReplicaSet'].includes(node.type);
    let effectiveWidth = node.width;
    let effectiveHeight = node.height;
    const nodeStyle = { ...node.style };

    if (!isContainer) {
      const cardSize = calculateCardLayoutWithYoga({ ...node, data });
      effectiveWidth = node.data?.isManuallyResized ? Math.max(node.width || 0, cardSize.width) : cardSize.width;
      effectiveHeight = node.data?.isManuallyResized ? Math.max(node.height || 0, cardSize.height) : cardSize.height;
      delete (nodeStyle as any).height;
      nodeStyle.width = effectiveWidth;
      nodeStyle.minHeight = effectiveHeight;
    }

    const effectiveMeasured = node.data?.isManuallyResized && node.measured
      ? node.measured
      : { width: effectiveWidth, height: effectiveHeight };

    return {
      ...node,
      width: effectiveWidth,
      height: effectiveHeight,
      measured: effectiveMeasured,
      style: nodeStyle,
      data: {
        ...data,
        ...handlers,
        type: node.type,
      }
    };
  });

  const nextNodes = layoutWorkloadContainers(hydrated, get);
  return resolveGlobalCollisions(nextNodes);
};

/** Synchronizes deployment metadata, replicas, and child pods. */
export const syncDeployment = (
  deployment: Node, 
  currentNodes: Node[], 
  replicasChange: number, 
  get: () => FlowState,
  podToInclude?: Node,
  forceRandomize = false
) => {
  const data = getNodeData(deployment);
  const childPods: Node[] = [];
  for (const node of currentNodes) {
    if (isChildPodOf(node, deployment.id)) childPods.push(node);
  }
  let pods = childPods;
  if (podToInclude) {
    pods = [podToInclude, ...childPods.filter(p => p.id !== podToInclude.id)];
  }

  const updatedDeployment = {
    ...deployment,
    data: { ...data, replicas: Math.max(0, Math.min(1000, (data.replicas || 0) + replicasChange)) }
  };

  const syncedPods = syncPodsInDeployment(updatedDeployment, pods, pods[0], forceRandomize);

  if (syncedPods.length > 0) {
    const podTemplate = syncedPods[0].data as any;
    updatedDeployment.data = {
      ...updatedDeployment.data,
      status: podTemplate.status,
      runtime: podTemplate.runtime,
      webserver: podTemplate.webserver,
      image: podTemplate.image,
    };
  }

  const withHandlers = syncedPods.map(p => ({ 
    ...p, 
    parentId: deployment.id,
    data: {
      ...p.data,
      parentId: deployment.id,
      ...attachHandlers(p.id, get)
    }
  }));

  const { width, height, laidOutPods: laidOut } = calculateDeploymentLayoutWithYoga(updatedDeployment, withHandlers);

  const finalDeployment = {
    ...updatedDeployment,
    width,
    height,
    style: { ...updatedDeployment.style, width, height }
  };

  return { updatedDeployment: finalDeployment, laidOut };
};

/** Calculates the width and height needed to contain a deployment and its pods. */
export const calculateDeploymentDimensions = (deployment: Node, laidOut: Node[]) => {
  const { width, height } = calculateDeploymentLayoutWithYoga(deployment, laidOut);
  return { width, height };
};

const computeChildrenBounds = (children: Node[], container: Node, padding: number) => {
  let minX = 0;
  let minY = 0;
  let maxX = Math.max(container.width || 0, container.measured?.width || 320);
  let maxY = Math.max(container.height || 0, container.measured?.height || 160);

  children.forEach(child => {
    if (child.type === 'Internet') return;

    const childMinSize = getChildMinSize(child);
    const childWidth = Math.max(child.width || 0, child.measured?.width || 0, childMinSize.width);
    const childHeight = Math.max(child.height || 0, child.measured?.height || 0, childMinSize.height);

    if (child.position.x < padding / 2) minX = Math.min(minX, child.position.x - padding);
    if (child.position.y < padding / 2) minY = Math.min(minY, child.position.y - padding);

    maxX = Math.max(maxX, child.position.x + childWidth + padding);
    maxY = Math.max(maxY, child.position.y + childHeight + padding);
  });

  return { minX, minY, maxX, maxY };
};

/** Resizes a container node to fit its child nodes. */
export const syncContainerSize = (containerId: string | undefined, currentNodes: Node[]): Node[] => {
  if (!containerId) return currentNodes;

  let container: Node | undefined;
  const children: Node[] = [];
  for (const node of currentNodes) {
    if (node.id === containerId) container = node;
    if (node.parentId === containerId) children.push(node);
  }
  if (!container || children.length === 0) return currentNodes;

  const padding = 40;
  const { minX, minY, maxX, maxY } = computeChildrenBounds(children, container, padding);

  const shiftX = minX < 0 ? Math.abs(minX) : 0;
  const shiftY = minY < 0 ? Math.abs(minY) : 0;
  const newWidth = maxX + shiftX;
  const newHeight = maxY + shiftY;

  const isSizeChanged = Math.abs(newWidth - (container.width || 0)) > 1 ||
                        Math.abs(newHeight - (container.height || 0)) > 1 ||
                        shiftX > 0 || shiftY > 0;

  if (!isSizeChanged) return currentNodes;

  const nextNodes = currentNodes.map(n => {
    if (n.id === containerId) {
      return {
        ...n,
        position: { x: n.position.x - shiftX, y: n.position.y - shiftY },
        width: newWidth, height: newHeight,
        style: { ...n.style, width: newWidth, height: newHeight }
      };
    }
    if (n.parentId === containerId && (shiftX > 0 || shiftY > 0)) {
      return {
        ...n,
        position: { x: n.position.x + shiftX, y: n.position.y + shiftY }
      };
    }
    return n;
  });

  return container.parentId ? syncContainerSize(container.parentId, nextNodes) : nextNodes;
};

const getChildMinSize = (child: Node) => {
    if (child.type === 'Pod') return getPodMinimumSize(child.data);
    if (['Deployment', 'StatefulSet', 'Namespace', 'ReplicaSet'].includes(child.type || '')) {
        return { width: child.width || 320, height: child.height || 160 };
    }
    return { width: 160, height: 80 };
};
