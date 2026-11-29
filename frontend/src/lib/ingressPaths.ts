import { normalizeIngressPath } from '@/lib/utils';

export interface IngressClusterIpServices {
  readonly clusterIpServices: any[];
  readonly availableServiceNames: string[];
}

/**
 * Resolves ClusterIP services available to an Ingress node, filtered by namespace.
 */
export const resolveIngressClusterIpServices = (
  ingressNode: any,
  nodes: any[]
): IngressClusterIpServices => {
  const selectedNamespaceId = ingressNode?.parentId || ingressNode?.data?.parentId || null;
  const clusterIpServices = nodes.filter((candidate) => {
    if (candidate.type !== 'Service' || (candidate.data?.serviceType || 'ClusterIP') !== 'ClusterIP') {
      return false;
    }
    if (!selectedNamespaceId) {
      return !candidate.parentId || candidate.parentId === '';
    }
    return candidate.parentId === selectedNamespaceId;
  });

  const availableServiceNames = Array.from(
    new Set(
      clusterIpServices
        .map((candidate) => (candidate.data?.label as string) || candidate.id)
        .filter(Boolean)
    )
  );

  return { clusterIpServices, availableServiceNames };
};

/** Returns normalized paths that appear more than once in the same Ingress rule set. */
export const getDuplicateIngressPaths = (paths: Array<{ path?: string }>): Set<string> => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  paths.forEach((rule) => {
    const normalized = normalizeIngressPath(rule.path || '/');
    if (seen.has(normalized)) {
      duplicates.add(normalized);
    } else {
      seen.add(normalized);
    }
  });
  return duplicates;
};
