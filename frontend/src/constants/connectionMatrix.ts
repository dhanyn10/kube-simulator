import { K8sResourceType } from '@/types';

/**
 * Record mapping each source Kubernetes resource type to an array of valid target resource types.
 * Defines the macro-level edge connection matrix for canvas diagramming and validation.
 */
export const VALID_CONNECTIONS: Record<K8sResourceType | 'ReplicaSet', (K8sResourceType | 'ReplicaSet')[]> = {
  Internet: ['Service'],
  Ingress: ['Service'],
  Service: ['Deployment', 'StatefulSet', 'Pod', 'ReplicaSet', 'Service', 'Ingress'],
  Deployment: ['Service', 'PVC', 'ConfigMap', 'Secret', 'ResourceLimit'],
  ResourceLimit: ['Deployment', 'StatefulSet', 'ReplicaSet'],
  StatefulSet: ['Service', 'PVC', 'ConfigMap', 'Secret', 'ResourceLimit'],
  Pod: ['Service', 'PVC', 'ConfigMap', 'Secret'],
  ReplicaSet: ['Service', 'PVC', 'ConfigMap', 'Secret', 'ResourceLimit'],
  HPA: ['Deployment', 'StatefulSet', 'ReplicaSet'],
  VPA: ['Deployment', 'StatefulSet', 'ReplicaSet'],
  PVC: [],
  ConfigMap: [],
  Secret: [],
  Namespace: [],
  Role: [],
  IAM: [],
  Worker: [],
};

/**
 * Validates outgoing edge connection rules originating from an Internet source node.
 * Internet can strictly connect only to LoadBalancer or NodePort Services.
 *
 * @param targetType - The resource type of the connection target.
 * @param targetData - Optional node configuration data for the target node.
 * @returns An English error message if the connection is invalid, or `null` if valid.
 */
const checkInternetRules = (targetType: string, targetData?: Record<string, any>): string | null => {
  if (targetType === 'Ingress') {
    return 'Internet cannot connect directly to Ingress. Traffic must enter through an Ingress Controller exposed via a LoadBalancer or NodePort Service.';
  }
  if (targetType !== 'Service') return null;
  const targetServiceType = targetData?.serviceType || 'ClusterIP';
  return targetServiceType === 'LoadBalancer' || targetServiceType === 'NodePort'
    ? null
    : `Internet can only connect to LoadBalancer Services or NodePort Services. Cannot connect to ${targetServiceType} Service.`;
};

/**
 * Validates incoming edge connection rules targeting an Ingress resource node.
 * Ingress accepts incoming traffic from LoadBalancer or NodePort Services or Ingress Controller workloads.
 *
 * @param sourceType - The resource type of the connection source.
 * @param sourceData - Optional node configuration data for the source node.
 * @returns An English error message if the incoming connection is invalid, or `null` if valid.
 */
const checkIngressTargetRules = (sourceType: string, sourceData?: Record<string, any>): string | null => {
  if (sourceType === 'Service') {
    const sourceServiceType = sourceData?.serviceType || 'ClusterIP';
    return sourceServiceType === 'LoadBalancer' || sourceServiceType === 'NodePort'
      ? null
      : `${sourceServiceType} Service cannot be connected to Ingress. Only LoadBalancer or NodePort Services can connect to Ingress.`;
  }
  if (sourceType === 'Pod' || sourceType === 'Deployment' || sourceType === 'StatefulSet' || sourceType === 'ReplicaSet') {
    return 'Workloads cannot connect to Ingress. Ingress routes traffic to Workloads through a ClusterIP Service.';
  }
  return `${sourceType} cannot be connected to Ingress. Only LoadBalancer or NodePort Services can connect to Ingress.`;
};

/**
 * Validates outgoing edge connection rules originating from an Ingress resource node.
 * Ingress can strictly connect only to ClusterIP Services (bypassing direct routing to Pods/Deployments).
 *
 * @param targetType - The resource type of the connection target.
 * @param targetData - Optional node configuration data for the target node.
 * @returns An English error message if the outgoing connection is invalid, or `null` if valid.
 */
const checkIngressSourceRules = (targetType: string, targetData?: Record<string, any>): string | null => {
  if (targetType !== 'Service') {
    return `Ingress cannot be connected directly to ${targetType}. Ingress routes traffic strictly through a ClusterIP Service (via backend.service.name).`;
  }
  const targetServiceType = targetData?.serviceType || 'ClusterIP';
  return targetServiceType === 'ClusterIP'
    ? null
    : `Ingress can only connect to ClusterIP Service. Cannot connect to ${targetServiceType} Service.`;
};

/**
 * Validates incoming edge connection rules targeting a Service resource node.
 * Enforces specific restrictions for LoadBalancer Services.
 *
 * @param sourceType - The resource type of the connection source.
 * @param targetData - Optional node configuration data for the target node.
 * @returns An English error message if the incoming connection is invalid, or `null` if valid.
 */
const checkServiceTargetRules = (sourceType: string, targetData?: Record<string, any>): string | null => {
  const targetServiceType = targetData?.serviceType || 'ClusterIP';
  if (targetServiceType === 'LoadBalancer' && sourceType !== 'Internet' && sourceType !== 'Service' && sourceType !== 'Pod' && sourceType !== 'Deployment' && sourceType !== 'StatefulSet') {
    return `${sourceType} cannot be connected to LoadBalancer Service.`;
  }
  return null;
};

/**
 * Validates target Service types when originating from a LoadBalancer Service.
 *
 * @param targetData - Optional node configuration data for the target node.
 * @returns An English error message if target Service type is invalid, or `null` if valid.
 */
const checkLoadBalancerTargetService = (targetData?: Record<string, any>): string | null => {
  const targetServiceType = targetData?.serviceType || 'ClusterIP';
  return targetServiceType === 'ClusterIP' || targetServiceType === 'NodePort'
    ? null
    : `LoadBalancer Service cannot connect to ${targetServiceType} Service.`;
};

/**
 * Validates outgoing edge connection rules originating from a Service resource node.
 * Service nodes route traffic to Pods/Deployments (via spec.selector), Ingress, or downstream Services.
 *
 * @param targetType - The resource type of the connection target.
 * @param sourceData - Optional node configuration data for the source Service node.
 * @param targetData - Optional node configuration data for the target node.
 * @returns An English error message if the outgoing connection is invalid, or `null` if valid.
 */
const checkServiceSourceRules = (
  targetType: string,
  sourceData?: Record<string, any>,
  targetData?: Record<string, any>
): string | null => {
  const sourceServiceType = sourceData?.serviceType || 'ClusterIP';
  if (targetType === 'Pod' || targetType === 'Deployment' || targetType === 'StatefulSet' || targetType === 'ReplicaSet') {
    return null;
  }
  if (sourceServiceType === 'LoadBalancer' || sourceServiceType === 'NodePort') {
    if (targetType === 'Ingress') return null;
    if (targetType === 'Service') return checkLoadBalancerTargetService(targetData);
  }
  return null;
};

type RuleChecker = (
  sourceType: string,
  targetType: string,
  sourceData?: Record<string, any>,
  targetData?: Record<string, any>
) => string | null;

export const SPECIFIC_RULES: RuleChecker[] = [
  (sourceType, targetType, _sourceData, targetData) => (sourceType === 'Internet' ? checkInternetRules(targetType, targetData) : null),
  (sourceType, targetType, sourceData) => (targetType === 'Ingress' ? checkIngressTargetRules(sourceType, sourceData) : null),
  (sourceType, targetType, _sourceData, targetData) => (sourceType === 'Ingress' ? checkIngressSourceRules(targetType, targetData) : null),
  (sourceType, targetType, _sourceData, targetData) => (targetType === 'Service' ? checkServiceTargetRules(sourceType, targetData) : null),
  (sourceType, targetType, sourceData, targetData) => (sourceType === 'Service' ? checkServiceSourceRules(targetType, sourceData, targetData) : null),
];
