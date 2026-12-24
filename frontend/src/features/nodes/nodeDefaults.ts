import { Node } from '@xyflow/react';
import { K8sResourceType, K8sNodeData } from '@/types';
import type { FlowState } from '@/store/types';
import { DEFAULT_LOCAL_INGRESS_HOST, formatPodName, sanitizeSlug, stripTrailingNumberSuffix } from '@/lib/utils';
import {
  HPA_DEFAULT_MAX_REPLICAS,
  HPA_DEFAULT_MIN_REPLICAS,
  HPA_DEFAULT_TARGET_CPU,
} from '@/domain/k8s/hpaConfig';
import { isDuplicateResourceName } from './nodeNamingHelpers';

const handleRenamePod = (node: Node, rawClean: string, get: () => FlowState) => {
  let cleanBase = rawClean || 'pod';
  const currentParent = node.parentId ? get().nodes.find((n) => n.id === node.parentId) : null;
  if (currentParent && ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(currentParent.type || '')) {
    if (currentParent.type === 'StatefulSet' || currentParent.data?.workloadType === 'StatefulSet') {
      cleanBase = stripTrailingNumberSuffix(rawClean) || 'statefulset';
    }
    if (isDuplicateResourceName(cleanBase, currentParent.type || '', currentParent.parentId, get().nodes, currentParent.id)) {
      get().addLog?.('warn', `[Validation] Cannot rename: ${currentParent.type} '${cleanBase}' already exists in this namespace.`, 'UI');
      return;
    }
    get().updateNodeData(currentParent.id, { label: cleanBase });
    return;
  }

  if (isDuplicateResourceName(cleanBase, 'Pod', node.parentId, get().nodes, node.id)) {
    get().addLog?.('warn', `[Validation] Cannot rename: Pod '${cleanBase}' already exists in this namespace.`, 'UI');
    return;
  }
  const podHash = (node.data as K8sNodeData)?.podHash;
  const replicaSuffix = (node.data as K8sNodeData)?.replicaSuffix;
  const replicas = (node.data as K8sNodeData)?.replicas || 1;
  const newLabel = formatPodName(cleanBase, podHash, replicaSuffix, replicas);
  get().updateNodeData(node.id, {
    baseName: cleanBase,
    label: newLabel,
  });
};

/** Creates delete and rename handlers bound to a specific node id. */
export const createNodeHandlers = (id: string, get: () => FlowState) => ({
  onDelete: () => {
    const node = get().nodes.find((n: Node) => n.id === id);
    if (node) get().deleteNodes([node]);
  },
  onRename: (newName: string) => {
    const rawClean = sanitizeSlug(newName);
    const node = get().nodes.find((n: Node) => n.id === id);
    if (node?.type === 'Pod') {
      handleRenamePod(node, rawClean, get);
      return;
    }
    const cleanBase = rawClean || node?.type?.toLowerCase() || 'resource';
    if (node && isDuplicateResourceName(cleanBase, node.type || '', node.parentId, get().nodes, id)) {
      get().addLog?.('warn', `[Validation] Cannot rename: ${node.type} '${cleanBase}' already exists.`, 'UI');
      return;
    }
    get().updateNodeData(id, { label: cleanBase });
  }
});

/**
 * Generates initial default node data payload according to Kubernetes resource type.
 *
 * @param type K8s resource node type
 * @param id Unique node ID
 * @param get Store state getter
 * @returns Initial node data object with defaults and handlers attached
 */
export const getInitialData = (type: K8sResourceType, id: string, get: () => FlowState): K8sNodeData => {
  const handlers = createNodeHandlers(id, get);
  const base: K8sNodeData = {
    label: `new-${type.toLowerCase()}`,
    type,
    image: '',
    status: 'pending',
    ...handlers,
    displaySettings: {},
    yamlSettings: {}
  };

  switch (type) {
    case 'Service':
      return {
        ...base,
        serviceType: 'ClusterIP',
        port: 80,
        targetPort: 80,
        nodePort: undefined,
        selector: 'app-label',
        displaySettings: { serviceType: true, nodePort: true, port: true, targetPort: true, selector: true },
        yamlSettings: { serviceType: true, nodePort: true, targetPort: true, selector: true }
      };
    case 'Pod':
      return {
        ...base,
        replicas: 1,
        image: '',
        restartPolicy: 'Always',
        workloadType: 'Deployment',
        status: 'pending',
        displaySettings: { image: true, resources: false, restartPolicy: true, workloadType: true },
        yamlSettings: { image: true, resources: true, restartPolicy: true, workloadType: true }
      };
    case 'Deployment':
    case 'StatefulSet':
      return {
        ...base,
        replicas: 0,
        image: '',
        workloadType: type === 'StatefulSet' ? 'StatefulSet' : 'Deployment',
        status: 'pending',
        displaySettings: { image: true, resources: false, workloadType: true },
        yamlSettings: { image: true, resources: true, workloadType: true }
      };
    case 'Ingress':
      return {
        ...base,
        ingressHost: DEFAULT_LOCAL_INGRESS_HOST,
        ingressEnvironment: 'local',
        ingressPath: '/',
        displaySettings: { host: true, path: false },
        yamlSettings: { path: true }
      };
    case 'HPA':
      return {
        ...base,
        minReplicas: HPA_DEFAULT_MIN_REPLICAS,
        // Initial values for a new HPA only; editing never re-applies them.
        maxReplicas: HPA_DEFAULT_MAX_REPLICAS,
        targetCPU: HPA_DEFAULT_TARGET_CPU,
        displaySettings: { replicas: false, targetCPU: false, targetMemory: false },
        yamlSettings: { replicas: true, targetCPU: true, targetMemory: true }
      };
    case 'VPA':
      return {
        ...base,
        updateMode: 'Off',
        displaySettings: { updateMode: true },
        yamlSettings: { updateMode: true }
      };
    case 'Internet':
      return {
        ...base,
        displaySettings: { traffic: false }
      };
    case 'PVC':
      return {
        ...base,
        displaySettings: { storageClass: false },
        yamlSettings: { storageClass: true }
      };
    case 'ConfigMap':
    case 'Secret':
      return {
        ...base,
        displaySettings: { data: false },
        yamlSettings: { data: true }
      };
    case 'Role':
      return {
        ...base,
        rules: [
          {
            apiGroups: [''],
            resources: ['pods', 'services'],
            verbs: ['get', 'list', 'watch']
          }
        ],
        displaySettings: { rules: true },
        yamlSettings: { rules: true }
      };
    default:
      return base;
  }
};
