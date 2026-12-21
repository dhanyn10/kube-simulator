import { Node } from '@xyflow/react';
import { formatPodName, parsePodHashFromLabel } from '@/lib/utils';

/**
 * Collects the workload names that autocomplete treats as deployment targets.
 * Both `Deployment` and `StatefulSet` nodes are included, so scaling, image
 * updates and rollout suggestions work for either workload kind.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns Display names (node `data.label`, falling back to the node id).
 */
export const getDeploymentNames = (nodes: Node[]): string[] => {
  return nodes.filter(n => n.type === 'Deployment' || n.type === 'StatefulSet').map(d => String(d.data?.label ?? d.id));
};

/**
 * Extracts and compiles all active pod names from canvas nodes.
 * Expands stacked pod replica suffixes (`replicaSuffixes`) so every individual pod
 * instance is listed as a selectable option in autocomplete dropdowns.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns Array of formatted full pod name strings.
 */
const resolvePodBaseNameForAutocomplete = (data: any, fallback: string): string => {
  if (typeof data?.baseName === 'string' && data.baseName) return data.baseName;
  const label = typeof data?.label === 'string' ? data.label : '';
  const suffix = typeof data?.replicaSuffix === 'string' ? data.replicaSuffix : '';
  const hash = (typeof data?.podHash === 'string' && data.podHash) || parsePodHashFromLabel(label, suffix);
  let base = label;
  if (base && suffix && base.endsWith(`-${suffix}`)) base = base.slice(0, -(suffix.length + 1));
  if (base && hash && base.endsWith(`-${hash}`)) base = base.slice(0, -(hash.length + 1));
  return base || fallback;
};

export const getPodNames = (nodes: Node[]): string[] => {
  const podNames: string[] = [];
  nodes.filter(n => n.type === 'Pod').forEach(p => {
    const data = (p.data || {}) as any;
    const isStatefulSet = data.workloadType === 'StatefulSet' || data.type === 'StatefulSet';
    const suffixes = Array.isArray(data.replicaSuffixes)
      ? data.replicaSuffixes.filter((suf: unknown): suf is string => typeof suf === 'string' && suf.length > 0)
      : [];
    if (suffixes.length > 1) {
      const baseName = resolvePodBaseNameForAutocomplete(data, 'pod');
      const podHash = data.podHash || parsePodHashFromLabel(data.label, data.replicaSuffix);
      suffixes.forEach((suf: string) => {
        podNames.push(isStatefulSet ? `${baseName}-${suf}` : formatPodName(baseName, podHash, suf));
      });
      return;
    }
    const replicas = Number(data.replicas);
    if (isStatefulSet && Number.isFinite(replicas) && replicas > 1) {
      const baseName = resolvePodBaseNameForAutocomplete(data, 'pod');
      const startOrdinal = Number.parseInt(String(data.replicaSuffix ?? '0'), 10);
      const start = Number.isFinite(startOrdinal) ? startOrdinal : 0;
      for (let offset = 0; offset < replicas; offset++) {
        podNames.push(`${baseName}-${start + offset}`);
      }
      return;
    }
    podNames.push(String(data?.label ?? p.id));
  });
  return podNames;
};

const extractCanvasFieldNames = (nodes: Node[], fieldKey: string, suffix = ''): string[] => {
  const names: string[] = [];
  nodes.forEach((n) => {
    const list = n.data?.[fieldKey];
    if (Array.isArray(list)) {
      list.forEach((item: any) => {
        if (item?.name) names.push(item.name + suffix);
      });
    }
  });
  return Array.from(new Set(names));
};

/**
 * Collects RoleBinding names for autocomplete. Every Role found on any node's
 * `data.roles` array is exposed under the simulated binding name `<role>-binding`.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns De-duplicated RoleBinding names.
 */
export const getRoleBindingNames = (nodes: Node[]): string[] => extractCanvasFieldNames(nodes, 'roles', '-binding');

/**
 * Collects plain Role names for autocomplete from every node's `data.roles` array.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns De-duplicated role names.
 */
export const getRoleNames = (nodes: Node[]): string[] => extractCanvasFieldNames(nodes, 'roles');

/**
 * Collects ConfigMap names for autocomplete from every node's `data.configMaps` array.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns De-duplicated ConfigMap names.
 */
export const getConfigMapNames = (nodes: Node[]): string[] => extractCanvasFieldNames(nodes, 'configMaps');

/**
 * Collects Secret names for autocomplete from every node's `data.secrets` array.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns De-duplicated Secret names.
 */
export const getSecretNames = (nodes: Node[]): string[] => extractCanvasFieldNames(nodes, 'secrets');
