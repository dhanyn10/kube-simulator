/**
 * Environment variable collection from attached ConfigMaps, Secrets, and connected nodes.
 */

import { getSecretNodeItems } from '@/lib/secretNodeData';
import { resolveManifestName, sanitizeConfigKey, sanitizeName } from './sharedPrimitives';

/** Appends de-duplicated environment entries from attached ConfigMaps. */
const getEnvFromAttachedConfigMaps = (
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
const getEnvFromAttachedSecrets = (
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
const getEnvFromConnectedNode = (
  sourceNode: any,
  seenKeys: Set<string>,
  env: any[]
) => {
  if (!sourceNode) return;
  const isCm = sourceNode.type === 'ConfigMap';
  const isSec = sourceNode.type === 'Secret';
  if (!isCm && !isSec) return;

  const rawLabel = sourceNode.data?.label;
  let defaultResourceName = 'secret';
  if (isCm) {
    defaultResourceName = 'configmap';
  }
  let resourceName = defaultResourceName;
  if (rawLabel) {
    resourceName = resolveManifestName(sourceNode);
  }
  const items = isCm ? sourceNode.data?.configData : getSecretNodeItems(sourceNode.data);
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

const appendEnvFromEdges = (
  edges: any[] | undefined,
  endpoint: 'source' | 'target',
  nodeMap: Map<string, any>,
  seenKeys: Set<string>,
  env: any[]
) => {
  for (const edge of edges || []) {
    getEnvFromConnectedNode(nodeMap.get(edge[endpoint]), seenKeys, env);
  }
};

/** Collects environment entries from attached and connected configuration sources. */
export const getEnvFromNodeAndConnections = (
  data: any,
  targetIDs: string[],
  targetEdgeMap: Map<string, any[]>,
  nodeMap: Map<string, any>,
  sourceEdgeMap?: Map<string, any[]>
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
    appendEnvFromEdges(targetEdgeMap.get(id), 'source', nodeMap, seenKeys, env);
    appendEnvFromEdges(sourceEdgeMap?.get(id), 'target', nodeMap, seenKeys, env);
  });

  return env.length > 0 ? env : undefined;
};
