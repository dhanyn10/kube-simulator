import { K8sNodeData } from '@/types';
import { parseCPU, parseMemory } from '@/lib/utils';
import { getSecretNodeItems } from '@/features/canvas/secretNodeHelpers';

const calculateResourceLimitContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 92;
  try {
    const cpuReq = parseCPU(data.cpuRequest || '500m');
    const cpuLim = parseCPU(data.cpuLimit || '1000m');
    const memReq = parseMemory(data.memoryRequest || '256Mi');
    const memLim = parseMemory(data.memoryLimit || '512Mi');
    if (cpuReq > cpuLim || memReq > memLim) {
      height += 24;
    }
  } catch {
    // fallback gracefully
  }
  return height;
};

const calculateHpaContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 0;
  if (data.displaySettings?.replicas !== false) height += 38;
  if (data.displaySettings?.targetMemory !== false) height += 34;
  if (data.displaySettings?.targetCPU !== false) height += 80;
  return height;
};

const calculateRoleContentHeight = (data: Partial<K8sNodeData>): number => {
  const rules = data.rules || [];
  if (data.displaySettings?.rules !== false && rules.length > 0) {
    const displayedRules = Math.min(rules.length, 2);
    const overflowHeight = rules.length > 2 ? 18 : 0;
    return 24 + displayedRules * 38 + overflowHeight;
  }
  return 0;
};

const calculateConfigMapContentHeight = (data: Partial<K8sNodeData>): number => {
  const configData = data.configData || [];
  if (data.displaySettings?.data !== false && configData.length > 0) {
    const displayedItems = Math.min(configData.length, 3);
    const overflowHeight = configData.length > 3 ? 18 : 0;
    return 24 + displayedItems * 18 + overflowHeight;
  }
  return 0;
};

const calculateSecretContentHeight = (data: Partial<K8sNodeData>): number => {
  const secretItems = getSecretNodeItems(data);
  if (data.displaySettings?.data !== false && secretItems.length > 0) {
    const displayedItems = Math.min(secretItems.length, 3);
    const overflowHeight = secretItems.length > 3 ? 18 : 0;
    return 24 + displayedItems * 18 + overflowHeight;
  }
  return 0;
};

const calculatePvcContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 58;
  if (data.displaySettings?.status === false) height -= 22;
  if (data.displaySettings?.capacity === false) height -= 18;
  if (data.displaySettings?.access === false) height -= 18;
  if (data.displaySettings?.storageClass !== false && data.storageClass) {
    height += 28;
  }
  return height;
};

const calculateServiceContentHeight = (data: Partial<K8sNodeData>): number => {
  let height = 0;
  if (data.displaySettings?.serviceType !== false) height += 18;
  if (data.displaySettings?.port !== false) height += 18;
  if (data.displaySettings?.targetPort !== false) height += 18;
  const serviceType = data.serviceType || 'ClusterIP';
  const isNodePortOrLb = serviceType === 'NodePort' || serviceType === 'LoadBalancer';
  if (isNodePortOrLb && data.nodePort) height += 18;
  if (data.displaySettings?.selector !== false) height += 40;
  return height;
};

const calculateIngressContentHeight = (data: Partial<K8sNodeData>): number => {
  const totalPaths =
    data.displaySettings?.path !== false && Array.isArray(data.ingressPaths)
      ? data.ingressPaths.length
      : 0;
  if (totalPaths <= 1) return 0;
  const visibleRows = Math.min(totalPaths, 3) + (totalPaths > 3 ? 1 : 0);
  return (visibleRows - 1) * 16;
};

/**
 * Calculates extra content height for a specific node type based on internal fields and display settings.
 */
export const calculateCardContentExtraHeight = (nodeType: string, data: K8sNodeData): number => {
  switch (nodeType) {
    case 'ResourceLimit':
      return calculateResourceLimitContentHeight(data);
    case 'HPA':
      return calculateHpaContentHeight(data);
    case 'VPA':
      return 96;
    case 'Role':
      return calculateRoleContentHeight(data);
    case 'ConfigMap':
      return calculateConfigMapContentHeight(data);
    case 'Secret':
      return calculateSecretContentHeight(data);
    case 'PVC':
      return calculatePvcContentHeight(data);
    case 'Service':
      return calculateServiceContentHeight(data);
    case 'Ingress':
      return calculateIngressContentHeight(data);
    default:
      return 0;
  }
};
