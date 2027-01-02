import { K8sConfigMapItem } from '@/types';
import { sanitizeConfigKey } from '@/lib/configKey';
import { sanitizeSlug } from '@/lib/utils';
import type { KeyValueItem } from '@/types/formTypes';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import rawPredefinedKeys from './configMapPredefinedKeys.json';

export type ConfigRow = KeyValueItem;

interface ValueSuggestionItem {
  readonly value: string;
  readonly label: string;
  readonly description: string;
}

interface KeySuggestion {
  readonly key: string;
  readonly label: string;
  readonly valueSuggestions: readonly ValueSuggestionItem[];
  readonly hint: string;
}

export const PREDEFINED_KEYS: readonly KeySuggestion[] = rawPredefinedKeys;

const matchesQuery = (text: string, q: string): boolean => text.toLowerCase().includes(q);

/**
 * Finds predefined key info for a given key name.
 */
export const findActiveKeyInfo = (keyName: string): KeySuggestion | undefined => {
  const normalizedKey = keyName.trim().toUpperCase();
  return PREDEFINED_KEYS.find((pk) => pk.key === normalizedKey);
};

/**
 * Filters predefined keys matching a user search key string.
 */
export const filterKeysByQuery = (keyQuery: string): KeySuggestion[] => {
  const normalizedQuery = keyQuery.toLowerCase();
  return PREDEFINED_KEYS.filter((presetKey) => matchesQuery(presetKey.key, normalizedQuery));
};

/**
 * Filters value suggestions for a specific key info matching a user search value string.
 */
export const filterValuesByQuery = (
  keyInfo: KeySuggestion | undefined,
  valueQuery: string
): readonly ValueSuggestionItem[] => {
  if (!keyInfo) return [];
  const normalizedQuery = valueQuery.toLowerCase();
  return keyInfo.valueSuggestions.filter(
    (option) => matchesQuery(option.value, normalizedQuery) || matchesQuery(option.description, normalizedQuery)
  );
};

/**
 * Constructs a standardized K8sConfigMapItem object.
 */
export const buildConfigMapItem = (
  initialId: string | undefined,
  rawName: string,
  configData: Array<{ key: string; value: string }>
): K8sConfigMapItem => {
  const suffix = crypto.randomUUID().split('-')[0];
  const id = initialId || `cm-${Date.now()}-${suffix}`;
  const trimmedName = rawName?.trim();
  const name = trimmedName ? sanitizeSlug(trimmedName) : id;
  return {
    id,
    name: name || id,
    configData: configData.map((entry) => ({
      key: sanitizeConfigKey(entry.key),
      value: entry.value,
    })),
  };
};

/**
 * Collects the raw underlying resource items from an overview list, removing the
 * currently edited item and de-duplicating entries that share the same name.
 *
 * @param items - Overview rows whose `rawItem` payloads should be extracted.
 * @param currentId - Id of the item being edited which must be excluded, if any.
 * @returns Unique raw items, in first-seen order, excluding the current one.
 */
export function extractUniqueRawItems<T extends { id: string; name: string }>(
  items: readonly OverviewItem[],
  currentId?: string | null
): T[] {
  const list: T[] = [];
  const seen = new Set<string>();
  items.forEach((item) => {
    const raw = item.rawItem as T;
    if (raw && raw.id !== currentId && !seen.has(raw.name)) {
      seen.add(raw.name);
      list.push(raw);
    }
  });
  return list;
}
