/** Pure helpers for reusable VPA profiles embedded in canvas nodes. */

import { Node } from '@xyflow/react';
import { K8sNodeData, K8sVpaItem } from '@/types';

/** Counts nodes that currently attach the given VPA profile. */
export const countVpaUsage = (nodes: Node[], vpaId: string): number =>
  nodes.filter((node) => {
    const data = node.data as K8sNodeData;
    return Array.isArray(data?.vpas) && data.vpas.some((vpa) => vpa?.id === vpaId);
  }).length;

/**
 * Merges reusable VPA profiles embedded in loaded/imported nodes into the library.
 * This keeps a profile created in one canvas available in every other canvas.
 */
export const mergeEmbeddedVpaItems = (
  nodes: Node[],
  library: K8sVpaItem[]
): { items: K8sVpaItem[]; added: K8sVpaItem[] } => {
  const knownIds = new Set(library.map((item) => item.id));
  const knownNames = new Set(library.map((item) => item.name));
  const added: K8sVpaItem[] = [];

  for (const node of nodes) {
    const data = node?.data as K8sNodeData | undefined;
    const attached = Array.isArray(data?.vpas) ? data.vpas : [];
    for (const item of attached) {
      const id = String(item?.id || '');
      const name = String(item?.name || '');
      if (!id || !name || knownIds.has(id) || knownNames.has(name)) continue;
      knownIds.add(id);
      knownNames.add(name);
      added.push(item as K8sVpaItem);
    }
  }

  return { items: added.length > 0 ? [...library, ...added] : library, added };
};
