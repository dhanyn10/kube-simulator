/** Layered precedence helpers for attached HPA/VPA profiles (lower/last item wins). */

import { K8sHpaItem, K8sVpaItem } from '@/types';

export type HpaProfileField = 'minReplicas' | 'maxReplicas' | 'targetCPU' | 'targetMemory';
export type VpaProfileField = 'updateMode';

export interface FieldOverrideInfo {
  overridden: boolean;
  overriddenBy?: string;
}

export type HpaFieldOverrides = Partial<Record<HpaProfileField, FieldOverrideInfo>>;
export type VpaFieldOverrides = Partial<Record<VpaProfileField, FieldOverrideInfo>>;

const HPA_FIELDS: readonly HpaProfileField[] = [
  'minReplicas',
  'maxReplicas',
  'targetCPU',
  'targetMemory',
];

const hasValue = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== '';

const isFieldPresent = (item: K8sHpaItem, field: HpaProfileField): boolean => {
  if (field === 'targetMemory') {
    const parsed = Number(item.targetMemory);
    return Number.isFinite(parsed) && parsed > 0;
  }
  return hasValue(item[field]);
};

const isVpaFieldPresent = (item: K8sVpaItem, field: VpaProfileField): boolean =>
  hasValue(item[field]);

const profileLabel = (item: { name?: string; id?: string }): string =>
  item.name || item.id || 'lower profile';

const findLastIndexAfter = <T>(
  items: readonly T[],
  index: number,
  predicate: (item: T) => boolean,
): number => {
  for (let i = items.length - 1; i > index; i--) {
    if (predicate(items[i])) return i;
  }
  return -1;
};

const buildOverrides = <T, F extends string>(
  items: readonly T[],
  index: number,
  fields: readonly F[],
  isPresent: (item: T, field: F) => boolean,
): Partial<Record<F, FieldOverrideInfo>> => {
  const item = items[index];
  const result: Partial<Record<F, FieldOverrideInfo>> = {};
  for (const field of fields) {
    if (!isPresent(item, field)) continue;
    const winnerIndex = findLastIndexAfter(items, index, (candidate) =>
      isPresent(candidate, field),
    );
    if (winnerIndex >= 0) {
      result[field] = {
        overridden: true,
        overriddenBy: profileLabel(items[winnerIndex] as { name?: string; id?: string }),
      };
    }
  }
  return result;
};

const normalizeItems = <T>(raw: unknown): T[] =>
  Array.isArray(raw) ? (raw.filter(Boolean) as T[]) : [];

/** Merges attached HPA profiles; the lower/last profile wins each parameter. */
export const resolveEffectiveHpaItem = (hpas: unknown): K8sHpaItem | null => {
  const items = normalizeItems<K8sHpaItem>(hpas);
  if (items.length === 0) return null;
  const winner = items[items.length - 1];
  const effective: K8sHpaItem = { ...winner };

  for (const field of HPA_FIELDS) {
    const source = [...items].reverse().find((item) => isFieldPresent(item, field));
    if (source) {
      effective[field] = source[field] as never;
    }
  }
  return effective;
};

/** Merges attached VPA profiles; the lower/last profile wins each parameter. */
export const resolveEffectiveVpaItem = (vpas: unknown): K8sVpaItem | null => {
  const items = normalizeItems<K8sVpaItem>(vpas);
  if (items.length === 0) return null;
  const winner = items[items.length - 1];
  const effective: K8sVpaItem = { ...winner };
  const source = [...items].reverse().find((item) => isVpaFieldPresent(item, 'updateMode'));
  if (source) {
    effective.updateMode = source.updateMode;
  }
  return effective;
};

/** Returns which HPA fields of each profile are overridden by a lower profile. */
export const getHpaOverrides = (hpas: unknown): HpaFieldOverrides[] => {
  const items = normalizeItems<K8sHpaItem>(hpas);
  return items.map((_, index) =>
    buildOverrides(items, index, HPA_FIELDS, isFieldPresent),
  );
};

/** Returns which VPA fields of each profile are overridden by a lower profile. */
export const getVpaOverrides = (vpas: unknown): VpaFieldOverrides[] => {
  const items = normalizeItems<K8sVpaItem>(vpas);
  return items.map((_, index) =>
    buildOverrides(items, index, ['updateMode'] as const, isVpaFieldPresent),
  );
};
