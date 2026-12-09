import { K8sNodeData } from '@/types';

/** Data keys that describe resources attached to a workload card. */
export type AttachedResourceKey =
  | 'roles'
  | 'configMaps'
  | 'secrets'
  | 'hpas'
  | 'vpas'
  | 'resourceLimits'
  | 'resourceLimitItemId'
  | 'resourceLimitOverrides';

export interface AttachedResourceDescriptor {
  readonly key: AttachedResourceKey;
  /** Extra fields that belong to the same attachment and must move with it. */
  readonly companionKeys?: readonly AttachedResourceKey[];
}

/**
 * Single source of truth for attached resources. Add new attached profiles here
 * so pod/parent synchronization and clearing stay in one place.
 */
export const ATTACHED_RESOURCE_DESCRIPTORS: readonly AttachedResourceDescriptor[] = [
  { key: 'roles' },
  { key: 'configMaps' },
  { key: 'secrets' },
  { key: 'hpas' },
  { key: 'vpas' },
  { key: 'resourceLimits', companionKeys: ['resourceLimitItemId', 'resourceLimitOverrides'] },
];

const getDescriptorKeys = (descriptor: AttachedResourceDescriptor): readonly AttachedResourceKey[] => [
  descriptor.key,
  ...(descriptor.companionKeys ?? []),
];

/**
 * Flat list of every data key that represents an attached resource, including
 * companion fields (`resourceLimitItemId`, `resourceLimitOverrides`).
 *
 * Derived from `ATTACHED_RESOURCE_DESCRIPTORS`, so a new attachment profile is
 * picked up automatically by pod/parent synchronization and clearing.
 */
export const ATTACHED_RESOURCE_KEYS: readonly AttachedResourceKey[] =
  ATTACHED_RESOURCE_DESCRIPTORS.flatMap(getDescriptorKeys);

/** Every attached field explicitly cleared, used when a pod leaves its controller. */
export const EMPTY_ATTACHED_RESOURCE_PATCH: Partial<K8sNodeData> = Object.fromEntries(
  ATTACHED_RESOURCE_KEYS.map((key) => [key, undefined])
) as Partial<K8sNodeData>;

const copyDefinedValues = (
  source: Partial<K8sNodeData>,
  keys: readonly AttachedResourceKey[]
): Record<string, unknown> => {
  const patch: Record<string, unknown> = {};
  for (const key of keys) {
    if (source[key] !== undefined) patch[key] = source[key];
  }
  return patch;
};

/** True when a patch touches an attached resource or one of its companion fields. */
export const hasAttachedResourceChange = (data: Partial<K8sNodeData>): boolean =>
  ATTACHED_RESOURCE_KEYS.some((key) => data[key] !== undefined);

/**
 * Keeps each attached field's own value. The previous implementation reused one
 * shared value for every defined field, so a patch containing two attachments
 * overwrote one with the other.
 */
export const pickAttachedResourceValues = (data: Partial<K8sNodeData>): Partial<K8sNodeData> => {
  const patch: Record<string, unknown> = {};
  for (const descriptor of ATTACHED_RESOURCE_DESCRIPTORS) {
    const keys = getDescriptorKeys(descriptor);
    if (!keys.some((key) => data[key] !== undefined)) continue;
    Object.assign(patch, copyDefinedValues(data, keys));
  }
  return patch as Partial<K8sNodeData>;
};

/** Builds the patch that removes attachments from sibling/child cards. */
export const buildAttachedResourceClearPatch = (
  data: Partial<K8sNodeData>
): Partial<K8sNodeData> => {
  const patch: Record<string, unknown> = {};
  for (const descriptor of ATTACHED_RESOURCE_DESCRIPTORS) {
    const keys = getDescriptorKeys(descriptor);
    if (!keys.some((key) => data[key] !== undefined)) continue;
    for (const key of keys) patch[key] = undefined;
  }
  return patch as Partial<K8sNodeData>;
};
