/** Pure helpers for reusable HPA profiles embedded in canvas nodes. */

import { Node } from '@xyflow/react';
import { K8sHpaItem, K8sNodeData } from '@/types';

/** Counts nodes that currently attach the given HPA profile. */
export const countHpaUsage = (nodes: Node[], hpaId: string): number =>
  nodes.filter((node) => {
    const data = node.data as K8sNodeData;
    return Array.isArray(data?.hpas) && data.hpas.some((hpa) => hpa?.id === hpaId);
  }).length;

/**
 * Merges reusable HPA profiles embedded in loaded/imported nodes into the library.
 * This keeps a profile created in one canvas available in every other canvas.
 */
export const mergeEmbeddedHpaItems = (
  nodes: Node[],
  library: K8sHpaItem[]
): { items: K8sHpaItem[]; added: K8sHpaItem[] } => {
  const knownIds = new Set(library.map((item) => item.id));
  const knownNames = new Set(library.map((item) => item.name));
  const added: K8sHpaItem[] = [];

  for (const node of nodes) {
    const data = node?.data as K8sNodeData | undefined;
    const attached = Array.isArray(data?.hpas) ? data.hpas : [];
    for (const item of attached) {
      const id = String(item?.id || '');
      const name = String(item?.name || '');
      if (!id || !name || knownIds.has(id) || knownNames.has(name)) continue;
      knownIds.add(id);
      knownNames.add(name);
      added.push(item as K8sHpaItem);
    }
  }

  return { items: added.length > 0 ? [...library, ...added] : library, added };
};
