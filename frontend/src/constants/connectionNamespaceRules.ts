const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);
const CONFIG_TYPES = new Set(['ConfigMap', 'Secret', 'PVC']);

const isWorkload = (resourceType: string): boolean => WORKLOAD_TYPES.has(resourceType);
const isConfigResource = (resourceType: string): boolean => CONFIG_TYPES.has(resourceType);

const checkServiceWorkloadNamespace = (
  sourceType: string,
  targetType: string,
  _sourceData?: Record<string, any>,
  _targetData?: Record<string, any>,
  sourceNs?: string,
  targetNs?: string
): string | null => {
  const isSvcWorkload = (sourceType === 'Service' && isWorkload(targetType)) || (isWorkload(sourceType) && targetType === 'Service');
  if (!isSvcWorkload) return null;
  return `Cross-namespace connection is not allowed: Service in namespace "${sourceNs}" cannot connect to workload in namespace "${targetNs}".`;
};

const checkIngressServiceNamespace = (
  sourceType: string,
  targetType: string,
  sourceNs?: string,
  targetNs?: string
): string | null => {
  if (sourceType === 'Ingress' && targetType === 'Service') {
    return `Cross-namespace backend is not allowed: Ingress in namespace "${sourceNs}" cannot route to Service in namespace "${targetNs}".`;
  }
  return null;
};

const checkWorkloadConfigNamespace = (
  sourceType: string,
  targetType: string,
  sourceNs?: string,
  targetNs?: string
): string | null => {
  const isMatch = (isWorkload(sourceType) && isConfigResource(targetType)) || (isConfigResource(sourceType) && isWorkload(targetType));
  if (isMatch) {
    return `Cross-namespace resource binding is not allowed: ${sourceType} in namespace "${sourceNs}" cannot bind to ${targetType} in namespace "${targetNs}".`;
  }
  return null;
};

const checkHpaWorkloadNamespace = (
  sourceType: string,
  targetType: string,
  sourceNs?: string,
  targetNs?: string
): string | null => {
  const isMatch = (sourceType === 'HPA' && isWorkload(targetType)) || (isWorkload(sourceType) && targetType === 'HPA');
  if (isMatch) {
    return `Cross-namespace scaling is not allowed: HPA in namespace "${sourceNs}" cannot scale workload in namespace "${targetNs}".`;
  }
  return null;
};

type NamespaceRuleChecker = (
  sourceType: string,
  targetType: string,
  sourceData?: Record<string, any>,
  targetData?: Record<string, any>,
  sourceNs?: string,
  targetNs?: string
) => string | null;

const NAMESPACE_RULES: NamespaceRuleChecker[] = [
  checkServiceWorkloadNamespace,
  (sourceType, targetType, _sourceData, _targetData, sourceNs, targetNs) => checkIngressServiceNamespace(sourceType, targetType, sourceNs, targetNs),
  (sourceType, targetType, _sourceData, _targetData, sourceNs, targetNs) => checkWorkloadConfigNamespace(sourceType, targetType, sourceNs, targetNs),
  (sourceType, targetType, _sourceData, _targetData, sourceNs, targetNs) => checkHpaWorkloadNamespace(sourceType, targetType, sourceNs, targetNs),
];

/** Validates namespace isolation for a proposed connection. */
export const checkNamespaceIsolation = (
  sourceType: string,
  targetType: string,
  sourceData?: Record<string, any>,
  targetData?: Record<string, any>,
  sourceNs?: string,
  targetNs?: string
): string | null => {
  if (!sourceNs || !targetNs || sourceNs === targetNs) {
    return null;
  }
  for (const checker of NAMESPACE_RULES) {
    const err = checker(sourceType, targetType, sourceData, targetData, sourceNs, targetNs);
    if (err) return err;
  }
  return null;
};
