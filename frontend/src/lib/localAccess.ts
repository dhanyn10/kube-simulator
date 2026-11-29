import { DEFAULT_LOCAL_INGRESS_HOST, isLocalhostHost, normalizeIngressPath } from './utils';

export type IngressLocalAccess = {
  readonly host: string;
  readonly path: string;
  readonly url: string;
  readonly controllerServiceName?: string;
  readonly controllerPort?: number;
  readonly hasController: boolean;
};

const isValidServicePort = (value: unknown): boolean => {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
};

const isValidNodePort = (value: unknown): number | undefined => {
  const port = Number(value);
  return Number.isInteger(port) && port >= 30000 && port <= 32767 ? port : undefined;
};

const matchesIngressReference = (value: unknown, ingressId: string, ingressLabel: string): boolean =>
  typeof value === 'string' && (value === ingressId || value === ingressLabel);

const isExternallyAccessibleService = (node: any): boolean => {
  if (node?.type !== 'Service') return false;
  const serviceType = node.data?.serviceType || 'ClusterIP';
  return serviceType === 'NodePort' || serviceType === 'LoadBalancer';
};

const resolveControllerPort = (service: any): number | undefined => {
  const serviceType = service.data?.serviceType || 'ClusterIP';
  if (serviceType === 'LoadBalancer') {
    return isValidServicePort(service.data?.port) ? Number(service.data.port) : 80;
  }
  return isValidNodePort(service.data?.nodePort);
};

/**
 * Resolves how an Ingress is actually reachable from Docker Desktop/Kubernetes Desktop.
 * Prefers a NodePort/LoadBalancer Service connected to the Ingress, then falls back
 * to field-based targeting (`ingressTargets` / `selector`).
 */
export const resolveIngressLocalAccess = (
  ingressNode: any,
  nodes: any[] = [],
  edges: any[] = []
): IngressLocalAccess => {
  const ingressId = ingressNode?.id || '';
  const ingressLabel = ingressNode?.data?.label || ingressId;
  const rawHost = ingressNode?.data?.ingressHost || DEFAULT_LOCAL_INGRESS_HOST;
  const host = isLocalhostHost(rawHost) ? 'localhost' : rawHost.trim().toLowerCase();
  const path = normalizeIngressPath(
    ingressNode?.data?.ingressPaths?.[0]?.path || ingressNode?.data?.ingressPath || '/'
  );

  const connectedIds = new Set(
    edges
      .filter((edge) => edge.source === ingressId || edge.target === ingressId)
      .map((edge) => (edge.source === ingressId ? edge.target : edge.source))
  );

  const candidates = nodes.filter(isExternallyAccessibleService);
  const connectedController = candidates.find((service) => connectedIds.has(service.id));
  const referencedController = candidates.find((service) => {
    const targets = Array.isArray(service.data?.ingressTargets) ? service.data.ingressTargets : [];
    return (
      targets.some((target: string) => matchesIngressReference(target, ingressId, ingressLabel)) ||
      matchesIngressReference(service.data?.selector, ingressId, ingressLabel)
    );
  });
  const controller = connectedController || referencedController;

  const controllerPort = controller ? resolveControllerPort(controller) : undefined;
  const url = controllerPort ? `http://${host}:${controllerPort}${path}` : `http://${host}${path}`;

  return {
    host,
    path,
    url,
    controllerServiceName: controller ? controller.data?.label || controller.id : undefined,
    controllerPort,
    hasController: Boolean(controller),
  };
};
