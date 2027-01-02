/** Pure helpers for reusable Role profiles embedded in canvas nodes. */

import { Node } from '@xyflow/react';
import { K8sNodeData, K8sRoleItem } from '@/types';

/** Counts nodes that currently attach the given Role profile. */
export const countRoleUsage = (nodes: Node[], roleId: string): number =>
  nodes.filter((node) => {
    const data = node.data as K8sNodeData;
    return Array.isArray(data?.roles) && data.roles.some((role) => role?.id === roleId);
  }).length;

/** Merges Role profiles embedded in loaded/imported nodes into the library. */
export const mergeEmbeddedRoleItems = (
  nodes: Node[],
  library: K8sRoleItem[]
): { items: K8sRoleItem[]; added: K8sRoleItem[] } => {
  const knownIds = new Set(library.map((item) => item.id));
  const knownNames = new Set(library.map((item) => item.name));
  const added: K8sRoleItem[] = [];

  for (const node of nodes) {
    const data = node?.data as K8sNodeData | undefined;
    const attached = Array.isArray(data?.roles) ? data.roles : [];
    for (const item of attached) {
      const id = String(item?.id || '');
      const name = String(item?.name || '');
      if (!id || !name || knownIds.has(id) || knownNames.has(name)) continue;
      knownIds.add(id);
      knownNames.add(name);
      added.push(item as K8sRoleItem);
    }
  }

  return { items: added.length > 0 ? [...library, ...added] : library, added };
};
