/**
 * Manifest assembly, ordering, and YAML serialization for the client-side exporter.
 * The output is a stable multi-document YAML string generated from canvas graph data.
 */

import yaml from 'js-yaml';
import type { K8sManifest } from './types';
import { resolveEffectiveHpaItem, resolveEffectiveVpaItem } from '@/domain/k8s/autoscalingOverrides';
import { sanitizeName, buildEdgeMaps, getNamespace } from './shared';
import { buildPodOrDeploymentManifest } from './workloads';
import { buildServiceManifest, buildIngressManifest } from './networking';
import { buildConfigMapManifest, buildSecretManifest, buildPvcManifest, isStatefulSetVolumeClaimTemplate, buildHpaManifest, buildVpaManifest } from './resources';
import { buildAttachedConfigMapManifest, buildAttachedSecretManifest, buildAttachedHpaManifest, buildAttachedVpaManifest, buildAttachedRoleManifest, buildAttachedRoleBindingManifest, buildRoleBindingManifestForNode, buildRoleManifest, KIND_ORDER } from './attached';

/** Builds the primary Kubernetes manifest for one canvas node, or null when skipped. */
const buildNodeManifest = (
  node: any,
  nodeMap: Map<string, any>,
  sourceEdgeMap: Map<string, any[]>,
  targetEdgeMap: Map<string, any[]>
): K8sManifest | null => {
  if (!node.type || !node.data?.label || node.type === 'Internet') return null;

  if (node.type === 'Pod' && node.parentId) {
    const parent = nodeMap.get(node.parentId);
    if (parent && parent.type !== 'Namespace') return null;
  }

  const name = sanitizeName(node.data.label);
  const namespace = getNamespace(node, nodeMap);
  const metadata: any = { name };
  if (namespace) metadata.namespace = namespace;

  switch (node.type) {
    case 'Pod':
    case 'Deployment':
    case 'StatefulSet':
    case 'ReplicaSet':
      return buildPodOrDeploymentManifest(
        node,
        metadata,
        name,
        targetEdgeMap,
        sourceEdgeMap,
        nodeMap
      ) as K8sManifest;
    case 'Service':
      return buildServiceManifest(node, metadata, name, nodeMap, sourceEdgeMap, targetEdgeMap) as K8sManifest;
    case 'Ingress':
      return buildIngressManifest(node, metadata, nodeMap, sourceEdgeMap, targetEdgeMap) as K8sManifest;
    case 'Namespace':
      return { apiVersion: 'v1', kind: 'Namespace', metadata: { name } };
    case 'ConfigMap':
      return buildConfigMapManifest(node, metadata) as K8sManifest;
    case 'Secret':
      return buildSecretManifest(node, metadata) as K8sManifest;
    case 'PVC':
      if (isStatefulSetVolumeClaimTemplate(node.id, nodeMap, targetEdgeMap, sourceEdgeMap)) {
        return null;
      }
      return buildPvcManifest(node, metadata) as K8sManifest;
    case 'HPA':
      return buildHpaManifest(node, metadata, nodeMap, sourceEdgeMap, targetEdgeMap);
    case 'VPA':
      return buildVpaManifest(node, metadata, nodeMap, sourceEdgeMap, targetEdgeMap);
    case 'Role':
      return buildRoleManifest(node, metadata) as K8sManifest;
    default:
      return null;
  }
};

/** De-duplicates manifests by kind/namespace/name and sorts them for stable YAML output. */
export const sortAndDeduplicateManifests = (manifests: any[]): any[] => {
  const seen = new Set<string>();
  const deduplicated: any[] = [];

  for (const m of manifests) {
    if (!m?.kind) continue;
    const ns = m.metadata?.namespace || '';
    const name = m.metadata?.name || '';
    const key = `${m.kind}/${ns}/${name}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduplicated.push(m);
    }
  }

  deduplicated.sort((firstManifest, secondManifest) => {
    const firstOrder = KIND_ORDER[firstManifest.kind] ?? 99;
    const secondOrder = KIND_ORDER[secondManifest.kind] ?? 99;
    if (firstOrder !== secondOrder) return firstOrder - secondOrder;
    const firstName = firstManifest.metadata?.name || '';
    const secondName = secondManifest.metadata?.name || '';
    return firstName.localeCompare(secondName);
  });

  return deduplicated;
};

const buildAttachedAutoscalerManifests = (
  node: any,
  nodeMap: Map<string, any>,
): K8sManifest[] => {
  const results: K8sManifest[] = [];
  const effectiveHpa = resolveEffectiveHpaItem(node.data?.hpas);
  if (effectiveHpa) {
    const attachedHpaManifest = buildAttachedHpaManifest(effectiveHpa, node, nodeMap);
    if (attachedHpaManifest) results.push(attachedHpaManifest);
  }
  const effectiveVpa = resolveEffectiveVpaItem(node.data?.vpas);
  if (effectiveVpa) {
    const attachedVpaManifest = buildAttachedVpaManifest(effectiveVpa, node, nodeMap);
    if (attachedVpaManifest) results.push(attachedVpaManifest);
  }
  return results;
};

/**
 * Generates multi-document Kubernetes YAML manifests client-side from the current canvas nodes and edges.
 *
 * @param nodes - All React Flow nodes on the canvas.
 * @param edges - All React Flow edges on the canvas.
 * @returns A YAML string containing all generated Kubernetes resource manifests.
 */
export const generateYamlClientSide = (nodes: any[], edges: any[]): string => {
  const nodeMap = new Map<string, any>(nodes.map((n) => [n.id, n]));
  const { sourceEdgeMap, targetEdgeMap } = buildEdgeMaps(edges);

  const manifests: K8sManifest[] = [];
  nodes.forEach((node) => {
    const manifest = buildNodeManifest(node, nodeMap, sourceEdgeMap, targetEdgeMap);
    if (manifest) {
      manifests.push(manifest);
    }

    if (node.type === 'Role') {
      const binding = buildRoleBindingManifestForNode(node, sanitizeName(node.data?.label || node.id), {
        name: sanitizeName(node.data?.label || node.id),
        namespace: getNamespace(node, nodeMap),
      });
      if (binding) {
        manifests.push(binding);
      }
    }

    const isNonNamespaceChildPod =
      node.type === 'Pod' &&
      Boolean(node.parentId) &&
      nodeMap.get(node.parentId)?.type !== 'Namespace';
    if (node.type === 'Namespace' || isNonNamespaceChildPod) {
      return;
    }

    if (Array.isArray(node.data?.roles)) {
      node.data.roles.forEach((r: any) => {
        const rm = buildAttachedRoleManifest(r, node, nodeMap);
        if (rm) manifests.push(rm);
      });
    }
    if (Array.isArray(node.data?.roleBindings)) {
      node.data.roleBindings.forEach((rb: any) => {
        const rbm = buildAttachedRoleBindingManifest(rb, node, nodeMap);
        if (rbm) manifests.push(rbm);
      });
    }
    if (Array.isArray(node.data?.configMaps)) {
      node.data.configMaps.forEach((cmItem: any) => {
        const attachedCmManifest = buildAttachedConfigMapManifest(cmItem, node, nodeMap);
        if (attachedCmManifest) {
          manifests.push(attachedCmManifest);
        }
      });
    }
    if (Array.isArray(node.data?.secrets)) {
      node.data.secrets.forEach((secretItem: any) => {
        const attachedSecretManifest = buildAttachedSecretManifest(secretItem, node, nodeMap);
        if (attachedSecretManifest) {
          manifests.push(attachedSecretManifest);
        }
      });
    }
    manifests.push(...buildAttachedAutoscalerManifests(node, nodeMap));
  });

  const sortedManifests = sortAndDeduplicateManifests(manifests);
  if (sortedManifests.length === 0) return '';

  return sortedManifests.map((obj) => yaml.dump(obj, { indent: 2, noRefs: true, lineWidth: -1 }).trim()).join('\n---\n');
};

