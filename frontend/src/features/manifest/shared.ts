/**
 * Shared primitives and Kubernetes manifest helpers used by the modular generator.
 * These helpers stay deterministic and operate only on plain node, edge, and map data.
 */

import { DEFAULT_LOCAL_INGRESS_HOST, isValidRfc1123Host, sanitizeSlug, parseCPU, parseMemory } from '@/lib/utils';
import { getConnectedResourceLimitItem, getNodeResourceLimitItem } from '@/features/workload/resourceLimitItems';

/** Node types that can own child pods and produce workload manifests. */
export const WORKLOAD_TYPES = new Set(['Pod', 'Deployment', 'StatefulSet', 'ReplicaSet']);

/** Converts a canvas label into a DNS-safe Kubernetes resource name. */
export const sanitizeName = (label: string): string => {
  if (!label) return '';
  return sanitizeSlug(label);
};

/** Ingress class used when a node does not provide a valid class name. */
export const DEFAULT_INGRESS_CLASS_NAME = 'nginx';
/** Default service port used when a node does not provide a valid port. */
export const DEFAULT_SERVICE_PORT = 80;
/** Kubernetes Ingress path types accepted by the manifest generator. */
export const INGRESS_PATH_TYPES = new Set(['Exact', 'Prefix']);
/** Service types accepted by the manifest generator. */
export const VALID_SERVICE_TYPES = new Set(['ClusterIP', 'NodePort', 'LoadBalancer']);
/** External traffic policies accepted for NodePort and LoadBalancer services. */
export const VALID_EXTERNAL_TRAFFIC_POLICIES = new Set(['Cluster', 'Local']);

/** Raw ingress path rule supplied by the UI or derived from connected services. */
export type IngressPathRuleInput = {
  path?: string;
  pathType?: string;
  serviceName?: string;
  servicePort?: number | string;
};

/** Returns true when the value is a valid TCP port between 1 and 65535. */
export const isValidPort = (value: unknown): boolean => {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
};

/** Normalizes a port to a number, falling back when the value is invalid. */
export const normalizePort = (value: unknown, fallback: number): number =>
  isValidPort(value) ? Number(value) : fallback;

/** Service type normalized to one of the Kubernetes-supported values. */
export type NormalizedServiceType = 'ClusterIP' | 'NodePort' | 'LoadBalancer';

/** Normalizes an unknown service type to ClusterIP. */
export const normalizeServiceType = (value: unknown): NormalizedServiceType => {
  const candidate = typeof value === 'string' ? value.trim() : '';
  return VALID_SERVICE_TYPES.has(candidate) ? (candidate as NormalizedServiceType) : 'ClusterIP';
};

/** Returns true for the simulator pseudo service type "Headless". */
export const isHeadlessServiceType = (value: unknown): boolean =>
  typeof value === 'string' && value.trim() === 'Headless';

const isDecimalOctet = (value: string): boolean =>
  value.length > 0 &&
  value.length <= 3 &&
  Array.from(value).every((char) => char >= '0' && char <= '9') &&
  Number(value) <= 255;

/** Validates an explicit ClusterIP or the special value "None". */
export const resolveServiceClusterIP = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim();
  if (candidate === 'None') return 'None';
  const octets = candidate.split('.');
  return octets.length === 4 && octets.every(isDecimalOctet) ? candidate : undefined;
};

/** Normalizes and validates an ingress host, falling back to localhost. */
export const resolveIngressHost = (host: unknown): string => {
  const candidate = typeof host === 'string' ? host.trim().toLowerCase() : '';
  return candidate && isValidRfc1123Host(candidate) ? candidate : DEFAULT_LOCAL_INGRESS_HOST;
};

/** Normalizes and validates an ingress class name, falling back to nginx. */
export const resolveIngressClassName = (value: unknown): string => {
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return candidate && isValidRfc1123Host(candidate) ? candidate : DEFAULT_INGRESS_CLASS_NAME;
};

/**
 * Sanitizes a ConfigMap or Secret key to conform to Kubernetes key naming conventions
 * (alphanumeric characters, '-', '_' or '.').
 */
export const sanitizeConfigKey = (key: string): string => {
  if (!key) return '';
  const sanitized = key.trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
  return sanitized.replace(/_+/g, '_');
};

/** Builds source- and target-indexed edge maps for fast graph lookups. */
export const buildEdgeMaps = (edges: any[]) => {
  const sourceEdgeMap = new Map<string, any[]>();
  const targetEdgeMap = new Map<string, any[]>();

  edges.forEach((e) => {
    if (!sourceEdgeMap.has(e.source)) sourceEdgeMap.set(e.source, []);
    sourceEdgeMap.get(e.source)!.push(e);

    if (!targetEdgeMap.has(e.target)) targetEdgeMap.set(e.target, []);
    targetEdgeMap.get(e.target)!.push(e);
  });

  return { sourceEdgeMap, targetEdgeMap };
};

/** Resolves the namespace name from a node's Namespace parent, if any. */
export const getNamespace = (node: any, nodeMap: Map<string, any>): string => {
  if (!node.parentId) return '';
  const parent = nodeMap.get(node.parentId);
  if (parent?.type === 'Namespace') {
    return sanitizeName(parent?.data?.label || '');
  }
  return '';
};

/** Checks whether any target workload has an attached or connected ResourceLimit node. */
export const hasConnectedResourceLimit = (
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): boolean => {
  return targetIDs.some((id) => {
    const targetEdges = targetEdgeMap.get(id) || [];
    if (targetEdges.some((e) => nodeMap.get(e.source)?.type === 'ResourceLimit')) {
      return true;
    }

    const sourceEdges = sourceEdgeMap.get(id) || [];
    return sourceEdges.some((e) => nodeMap.get(e.target)?.type === 'ResourceLimit');
  });
};

/** Builds a Kubernetes resources block from CPU and memory request/limit fields. */
export const createResourceObject = (data: any) => {
  let effectiveCpuReq = data.cpuRequest || data.cpuLimit;
  let effectiveMemReq = data.memoryRequest || data.memoryLimit;

  // QoS Admission Control integrity: requests must be <= limits
  if (data.cpuLimit && effectiveCpuReq && parseCPU(effectiveCpuReq) > parseCPU(data.cpuLimit)) {
    effectiveCpuReq = data.cpuLimit;
  }
  if (data.memoryLimit && effectiveMemReq && parseMemory(effectiveMemReq) > parseMemory(data.memoryLimit)) {
    effectiveMemReq = data.memoryLimit;
  }

  const requests: Record<string, string> = {};
  if (effectiveCpuReq) requests.cpu = effectiveCpuReq;
  if (effectiveMemReq) requests.memory = effectiveMemReq;

  const limits: Record<string, string> = {};
  if (data.cpuLimit) limits.cpu = data.cpuLimit;
  if (data.memoryLimit) limits.memory = data.memoryLimit;

  if (Object.keys(requests).length === 0 && Object.keys(limits).length === 0) {
    return undefined;
  }

  const res: any = { requests };
  if (Object.keys(limits).length > 0) res.limits = limits;
  return res;
};

/** Builds a resources block from the effective workload or connected-node limit values. */
export const getResourceConfig = (
  data: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
) => {
  if (data.yamlSettings?.resources === false) return undefined;

  const effective = getNodeResourceLimitItem(data, []) ??
    getConnectedResourceLimitItem(targetIDs, targetEdgeMap, sourceEdgeMap, nodeMap);
  if (!effective) return undefined;

  return createResourceObject({
    ...data,
    cpuRequest: effective.cpuRequest ?? data.cpuRequest,
    cpuLimit: effective.cpuLimit ?? data.cpuLimit,
    memoryRequest: effective.memoryRequest ?? data.memoryRequest,
    memoryLimit: effective.memoryLimit ?? data.memoryLimit,
  });
};

/** Appends de-duplicated environment entries from attached ConfigMaps. */
export const getEnvFromAttachedConfigMaps = (
  configMaps: any[],
  seenKeys: Set<string>,
  env: any[]
) => {
  configMaps.forEach((cm: any) => {
    if (!cm) return;
    const cmName = sanitizeName(cm.name) || 'configmap';
    if (!Array.isArray(cm.configData)) return;
    cm.configData.forEach((item: any) => {
      const key = sanitizeConfigKey(item?.key);
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        env.push({
          name: key,
          valueFrom: {
            configMapKeyRef: {
              name: cmName,
              key,
            },
          },
        });
      }
    });
  });
};

/** Appends de-duplicated environment entries from attached Secrets. */
export const getEnvFromAttachedSecrets = (
  secrets: any[],
  seenKeys: Set<string>,
  env: any[]
) => {
  secrets.forEach((sec: any) => {
    if (!sec) return;
    const secName = sanitizeName(sec.name) || 'secret';
    const items = sec.secretData || sec.configData;
    if (!Array.isArray(items)) return;
    items.forEach((item: any) => {
      const key = sanitizeConfigKey(item?.key);
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        env.push({
          name: key,
          valueFrom: {
            secretKeyRef: {
              name: secName,
              key,
            },
          },
        });
      }
    });
  });
};

/** Appends environment entries from a connected ConfigMap or Secret node. */
export const getEnvFromConnectedNode = (
  sourceNode: any,
  seenKeys: Set<string>,
  env: any[]
) => {
  if (!sourceNode) return;
  const isCm = sourceNode.type === 'ConfigMap';
  const isSec = sourceNode.type === 'Secret';
  if (!isCm && !isSec) return;

  const resourceName = sanitizeName(sourceNode.data?.label) || (isCm ? 'configmap' : 'secret');
  const items = isCm ? sourceNode.data?.configData : (sourceNode.data?.secretData || sourceNode.data?.configData);
  if (!Array.isArray(items)) return;

  items.forEach((item: any) => {
    const key = sanitizeConfigKey(item?.key);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    env.push({
      name: key,
      valueFrom: isCm
        ? { configMapKeyRef: { name: resourceName, key } }
        : { secretKeyRef: { name: resourceName, key } },
    });
  });
};

/** Collects environment entries from attached and connected configuration sources. */
export const getEnvFromNodeAndConnections = (
  data: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): any[] | undefined => {
  const env: any[] = [];
  const seenKeys = new Set<string>();

  if (Array.isArray(data?.configMaps)) {
    getEnvFromAttachedConfigMaps(data.configMaps, seenKeys, env);
  }
  if (Array.isArray(data?.secrets)) {
    getEnvFromAttachedSecrets(data.secrets, seenKeys, env);
  }

  targetIDs.forEach((id) => {
    const incoming = targetEdgeMap.get(id) || [];
    incoming.forEach((edge) => {
      getEnvFromConnectedNode(nodeMap.get(edge.source), seenKeys, env);
    });
  });

  return env.length > 0 ? env : undefined;
};

/** Finds PVC nodes connected to any of the supplied workload ids. */
export const getConnectedPvcNodes = (
  targetIDs: string[],
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): any[] => {
  const pvcNodes: any[] = [];
  const seenIds = new Set<string>();

  const addIfPvc = (n: any) => {
    if (n?.type === 'PVC' && !seenIds.has(n.id)) {
      seenIds.add(n.id);
      pvcNodes.push(n);
    }
  };

  targetIDs.forEach((id) => {
    const outgoing = sourceEdgeMap.get(id) || [];
    outgoing.forEach((e) => addIfPvc(nodeMap.get(e.target)));

    const incoming = targetEdgeMap.get(id) || [];
    incoming.forEach((e) => addIfPvc(nodeMap.get(e.source)));
  });

  return pvcNodes;
};

/** Builds pod volume and volumeMount entries for connected PVCs. */
export const getVolumeConfigForWorkload = (
  pvcNodes: any[]
): { volumes?: any[]; volumeMounts?: any[] } => {
  if (pvcNodes.length === 0) return {};

  const volumes: any[] = [];
  const volumeMounts: any[] = [];

  pvcNodes.forEach((pvcNode, index) => {
    const pvcName = sanitizeName(pvcNode.data?.label || 'data') || `data-${index}`;
    const volName = `vol-${pvcName}`;
    const mountPath = pvcNodes.length === 1 ? '/data' : `/data-${index}`;

    volumes.push({
      name: volName,
      persistentVolumeClaim: {
        claimName: pvcName,
      },
    });

    volumeMounts.push({
      name: volName,
      mountPath,
    });
  });

  return { volumes, volumeMounts };
};

/** Returns a workload id plus the ids of its direct child pods. */
export const getWorkloadTargetIDs = (node: any, nodeMap: Map<string, any>): string[] => {
  const targetIDs = [node.id];
  for (const n of nodeMap.values()) {
    if (n.parentId === node.id && n.type === 'Pod') {
      targetIDs.push(n.id);
    }
  }
  return targetIDs;
};

/** Merges image and port fallbacks from a child pod into the workload data. */
export const getWorkloadEffectiveData = (node: any, nodeMap: Map<string, any>): any => {
  const data = { ...node.data };
  for (const n of nodeMap.values()) {
    if (n.parentId === node.id && n.type === 'Pod') {
      if (!data.image && n.data?.image) {
        data.image = n.data.image;
      }
      if (!data.port && n.data?.port) {
        data.port = n.data.port;
      }
      break;
    }
  }
  return data;
};

/** Resolves the container image while honoring YAML export settings. */
export const resolveContainerImage = (data: any): string | undefined => {
  const image = data.image !== undefined ? data.image : 'nginx:alpine';
  return data.yamlSettings?.image !== false && image ? image : undefined;
};

/** Resolves the pod restart policy for controllers and standalone pods. */
export const resolveRestartPolicy = (data: any, isController: boolean): string => {
  if (data.yamlSettings?.restartPolicy === false) return '';
  if (!isController && data.restartPolicy) return data.restartPolicy;
  return 'Always';
};

/** Attaches connected PVC volumes and mounts to a pod spec. */
export const applyVolumeConfig = (
  spec: any,
  container: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): void => {
  const pvcNodes = getConnectedPvcNodes(targetIDs, sourceEdgeMap, targetEdgeMap, nodeMap);
  const { volumes, volumeMounts } = getVolumeConfigForWorkload(pvcNodes);
  if (volumeMounts && volumeMounts.length > 0) {
    container.volumeMounts = volumeMounts;
  }
  if (volumes && volumes.length > 0) {
    spec.volumes = volumes;
  }
};

/** Builds a Kubernetes pod spec from canvas workload data and connections. */
export const createPodSpec = (
  data: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>,
  isController = false,
  skipVolumes = false
) => {
  const container: any = {
    name: sanitizeName(data.label) || 'main',
  };

  const containerImage = resolveContainerImage(data);
  if (containerImage) {
    container.image = containerImage;
  }

  const env = getEnvFromNodeAndConnections(data, targetIDs, targetEdgeMap, nodeMap);
  if (env) {
    container.env = env;
  }

  if (data.port) {
    container.ports = [{ containerPort: Number(data.port) }];
  }

  const resources = getResourceConfig(data, targetIDs, targetEdgeMap, sourceEdgeMap, nodeMap);
  if (resources) {
    container.resources = resources;
  }

  const spec: any = {
    containers: [container],
  };
  const restartPolicy = resolveRestartPolicy(data, isController);
  if (restartPolicy) {
    spec.restartPolicy = restartPolicy;
  }

  if (!skipVolumes) {
    applyVolumeConfig(spec, container, targetIDs, targetEdgeMap, sourceEdgeMap, nodeMap);
  }

  return spec;
};

/** Checks whether a Service selector references the given workload node. */
export const isMatchingServiceSelector = (svc: any, node: any): boolean => {
  const sel = svc?.data?.selector;
  if (!sel) return false;
  const nodeLabel = node.data?.label;
  return (
    sel === node.id ||
    sel === nodeLabel ||
    sel === node.data?.baseName ||
    sanitizeName(sel) === sanitizeName(nodeLabel)
  );
};

/** Finds Services connected to or selecting a StatefulSet. */
export const findCandidateServicesForStatefulSet = (
  node: any,
  _name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): any[] => {
  const candidates: any[] = [];
  const seen = new Set<string>();

  const addCandidate = (s: any) => {
    if (s?.type === 'Service' && !seen.has(s.id)) {
      seen.add(s.id);
      candidates.push(s);
    }
  };

  for (const e of targetEdgeMap.get(node.id) || []) {
    addCandidate(nodeMap.get(e.source));
  }
  for (const e of sourceEdgeMap.get(node.id) || []) {
    addCandidate(nodeMap.get(e.target));
  }
  for (const n of nodeMap.values()) {
    if (n?.type === 'Service' && isMatchingServiceSelector(n, node)) {
      addCandidate(n);
    }
  }
  return candidates;
};

/** Resolves the governing Service name for a StatefulSet. */
export const resolveStatefulSetServiceName = (
  node: any,
  name: string,
  targetEdgeMap: Map<string, any[]>,
  sourceEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>
): string => {
  if (node.data?.serviceName) {
    return sanitizeName(node.data.serviceName);
  }
  const candidates = findCandidateServicesForStatefulSet(node, name, targetEdgeMap, sourceEdgeMap, nodeMap);
  if (candidates.length === 0) {
    return name;
  }
  const headlessSvc = candidates.find((s) => s.data?.serviceType === 'Headless');
  const chosen = headlessSvc || candidates[0];
  return sanitizeName(chosen.data?.label || chosen.id || name);
};

