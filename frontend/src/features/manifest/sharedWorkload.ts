/**
 * Workload resolution and pod spec assembly helpers.
 */

import { isValidPort, sanitizeName } from './sharedPrimitives';
import { getResourceConfig } from './sharedGraph';
import { getEnvFromNodeAndConnections } from './sharedEnv';
import { applyVolumeConfig } from './sharedStorage';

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
const resolveContainerImage = (data: any): string | undefined => {
  const image = data.image !== undefined ? data.image : 'nginx:alpine';
  return data.yamlSettings?.image !== false && image ? image : undefined;
};

/** Resolves the pod restart policy for controllers and standalone pods. */
const resolveRestartPolicy = (data: any, isController: boolean): string => {
  if (data.yamlSettings?.restartPolicy === false) return '';
  if (!isController && data.restartPolicy) return data.restartPolicy;
  return 'Always';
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

  const env = getEnvFromNodeAndConnections(data, targetIDs, targetEdgeMap, nodeMap, sourceEdgeMap);
  if (env) {
    container.env = env;
  }

  if (isValidPort(data.port)) {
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
