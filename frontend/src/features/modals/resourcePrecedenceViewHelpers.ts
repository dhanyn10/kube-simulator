import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';

export interface ComponentGroup {
  readonly componentId: string;
  readonly componentLabel: string;
  readonly componentType: string;
  readonly isCluster: boolean;
  readonly items: OverviewItem[];
}

export const isUnattachedItem = (item: OverviewItem): boolean =>
  !item.ownerNode?.id ||
  item.ownerNode.id === 'cluster-storage' ||
  item.ownerNode.id === 'unattached' ||
  !item.ownerNode?.label ||
  item.ownerNode.label === 'Cluster Storage' ||
  item.ownerNode.label === 'Cluster (Local Storage)';

export function getItemDataPairs(rawItem: any): Array<{ key: string; value: string }> {
  if (Array.isArray(rawItem?.secretData)) {
    return rawItem.secretData;
  }
  if (Array.isArray(rawItem?.configData)) {
    return rawItem.configData;
  }
  return [];
}

/** Groups overview rows by their owning canvas component (unattached rows share one group). */
export function buildComponentGroups(orderedItems: readonly OverviewItem[]): ComponentGroup[] {
  const map = new Map<string, ComponentGroup>();
  orderedItems.forEach((item) => {
    const isUnattached = isUnattachedItem(item);

    const compId = isUnattached ? 'unattached' : item.ownerNode.id;
    const compLabel = isUnattached ? '(No Component)' : item.ownerNode.label;
    const compType = isUnattached ? '' : (item.ownerNode.type || 'Node');
    const isCluster = isUnattached;
    const key = `${compId}::${compLabel}`;

    if (!map.has(key)) {
      map.set(key, {
        componentId: compId,
        componentLabel: compLabel,
        componentType: compType,
        isCluster,
        items: [],
      });
    }
    map.get(key)!.items.push(item);
  });
  return Array.from(map.values());
}

const matchesGroupSearch = (group: ComponentGroup, item: OverviewItem, query: string): boolean => {
  const idMatch = item.id.toLowerCase().includes(query);
  const nameMatch = item.name.toLowerCase().includes(query);
  const compMatch = group.componentLabel.toLowerCase().includes(query);
  const itemData = getItemDataPairs(item.rawItem);
  const dataMatch = itemData.some(
    (kv: { key?: string; value?: string }) =>
      kv?.key?.toLowerCase().includes(query) || kv?.value?.toLowerCase().includes(query)
  );
  return idMatch || nameMatch || compMatch || dataMatch;
};

/** Filters component groups (and their rows) by a free-text query. */
export function filterComponentGroups(groups: ComponentGroup[], search: string): ComponentGroup[] {
  if (!search.trim()) return groups;
  const query = search.toLowerCase();
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => matchesGroupSearch(group, item, query)),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Rebuilds the global ordered list by replacing the rows of one component with
 * its reordered rows, leaving other components untouched.
 */
export function reorderItemsWithinComponent(
  orderedItems: readonly OverviewItem[],
  compId: string,
  nextGroupItems: readonly OverviewItem[]
): OverviewItem[] {
  let nextGroupIdx = 0;
  return orderedItems.map((item) => {
    const isThisComp =
      item.ownerNode.id === compId ||
      (compId === 'unattached' && isUnattachedItem(item));
    if (isThisComp && nextGroupIdx < nextGroupItems.length) {
      const replacement = nextGroupItems[nextGroupIdx];
      nextGroupIdx += 1;
      return replacement;
    }
    return item;
  });
}

export function getComponentBoxColor(isCluster: boolean, isRose: boolean): string {
  if (isCluster) {
    return "text-slate-400 shrink-0";
  }
  return isRose ? "text-rose-400 shrink-0" : "text-teal-400 shrink-0";
}

export function getComponentBadgeStyle(isCluster: boolean, isRose: boolean): string {
  if (isCluster) {
    return "bg-slate-500/10 text-slate-400 border-slate-500/20";
  }
  return isRose
    ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
    : "bg-teal-500/10 text-teal-400 border-teal-500/20";
}
