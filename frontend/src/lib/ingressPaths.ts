import { normalizeIngressPath, safeRandom } from '@/lib/utils';

/** ClusterIP services and their names available to an Ingress node. */
export interface IngressClusterIpServices {
  readonly clusterIpServices: any[];
  readonly availableServiceNames: string[];
}

/** Per-field validation messages for one ingress path row. */
export interface IngressPathRowErrors {
  readonly path?: string;
  readonly port?: string;
  readonly service?: string;
}

/** Returns the namespace id attached to an Ingress node, if any. */
export const resolveIngressNamespaceId = (ingressNode: any): string | null =>
  ingressNode?.parentId || ingressNode?.data?.parentId || null;

/**
 * Resolves ClusterIP services available to an Ingress node, filtered by namespace.
 */
export const resolveIngressClusterIpServices = (
  ingressNode: any,
  nodes: any[]
): IngressClusterIpServices => {
  const selectedNamespaceId = resolveIngressNamespaceId(ingressNode);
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

/** Validates a URL path without relying on backtracking regular expressions. */
export const getIngressPathError = (rawPath: string): string | undefined => {
  const candidate = rawPath.trim();
  if (!candidate) return undefined;
  if (candidate.includes('?') || candidate.includes('#')) {
    return 'Query strings and fragments are not allowed.';
  }
  if (candidate.includes(' ')) return 'Spaces are not allowed.';
  const afterLeadingSlash = candidate.startsWith('/') ? candidate.slice(1) : candidate;
  if (afterLeadingSlash.includes('//')) return 'Use a single slash between segments.';
  return undefined;
};

/** Validates a backend service port against the Kubernetes allowed range. */
export const getIngressPortError = (port: unknown): string | undefined => {
  const value = Number(port);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    return 'Port must be an integer between 1 and 65535.';
  }
  return undefined;
};

/** Validates that a path rule targets a Service in the same namespace. */
export const getIngressServiceError = (
  serviceName: string,
  availableServiceNames: string[]
): string | undefined => {
  if (!serviceName) return 'Select a target Service.';
  if (!availableServiceNames.includes(serviceName)) {
    return 'Service is not available in this namespace.';
  }
  return undefined;
};

/** Collects all inline errors for one path-rule row. */
export const getIngressPathRowErrors = (
  row: { path?: string; servicePort?: number; serviceName?: string },
  availableServiceNames: string[]
): IngressPathRowErrors => ({
  path: getIngressPathError(row.path || ''),
  port: getIngressPortError(row.servicePort),
  service: getIngressServiceError(row.serviceName || '', availableServiceNames),
});

/** Compares editable path rows with the last saved snapshot. */
export const haveIngressPathsChanged = (
  current: Array<{ id?: string; path?: string; pathType?: string; serviceName?: string; servicePort?: number }>,
  saved: Array<{ id?: string; path?: string; pathType?: string; serviceName?: string; servicePort?: number }>
): boolean => {
  if (current.length !== saved.length) return true;
  return current.some((row, index) => {
    const previous = saved[index];
    return !previous
      || row.path !== previous.path
      || row.pathType !== previous.pathType
      || row.serviceName !== previous.serviceName
      || Number(row.servicePort) !== Number(previous.servicePort);
  });
};

/** Keeps ingressPath and the single ingressPaths row in sync when edited from the sidebar. */
export const createSingleIngressPathPatch = (data: any, rawPath: string): Record<string, unknown> => {
  const path = normalizeIngressPath(rawPath);
  const existing = Array.isArray(data?.ingressPaths) ? data.ingressPaths.slice(0, 1) : [];
  const first = existing[0];
  const row = {
    id: first?.id || safeRandom().toString(36).slice(2, 9),
    path,
    pathType: first?.pathType || 'Prefix',
    serviceName: first?.serviceName || data?.backendServiceName || '',
    servicePort: Number(first?.servicePort ?? data?.servicePort) || 80,
  };
  return { ingressPath: path, ingressPaths: [row] };
};
