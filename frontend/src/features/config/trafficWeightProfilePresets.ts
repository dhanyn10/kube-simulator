import type { TrafficWeightEntry, TrafficWeightProfile } from '@/types';
import { safeRandom } from '@/lib/utils';

/** Generates a unique identifier for a traffic weight entry. */
export const createTrafficWeightEntryId = (): string =>
  `tw-${Date.now().toString(36)}-${safeRandom().toString(36).slice(2, 8)}`;

/** Creates a new request-mix entry with the provided defaults. */
export const createTrafficWeightEntry = (
  label = 'New request',
  probability = 0.1,
  weight = 1
): TrafficWeightEntry => ({
  id: createTrafficWeightEntryId(),
  label,
  probability,
  weight,
});

export const WEB_MIXED_PROFILE: TrafficWeightProfile = {
  name: 'Web Mixed',
  entries: [
    { id: 'web-read', label: 'Read / Login', probability: 0.7, weight: 1 },
    { id: 'web-write', label: 'Light Action', probability: 0.2, weight: 3 },
    { id: 'web-upload', label: 'Upload / KTP Record', probability: 0.1, weight: 6 },
  ],
};

export const UPLOAD_HEAVY_PROFILE: TrafficWeightProfile = {
  name: 'Upload Heavy',
  entries: [
    { id: 'upload-read', label: 'Read / Login', probability: 0.4, weight: 1 },
    { id: 'upload-action', label: 'Light Action', probability: 0.25, weight: 2 },
    { id: 'upload-file', label: 'Upload / New Record', probability: 0.25, weight: 5 },
    { id: 'upload-bulk', label: 'Bulk Upload', probability: 0.1, weight: 10 },
  ],
};

export const COMPUTE_HEAVY_PROFILE: TrafficWeightProfile = {
  name: 'Compute / PoW Heavy',
  entries: [
    { id: 'compute-read', label: 'Read / Login', probability: 0.5, weight: 1 },
    { id: 'compute-light', label: 'Light Action', probability: 0.2, weight: 3 },
    { id: 'compute-hash', label: 'Hashing / PoW', probability: 0.2, weight: 8 },
    { id: 'compute-burst', label: 'Heavy Computation', probability: 0.1, weight: 15 },
  ],
};

export const TRAFFIC_WEIGHT_PRESETS: TrafficWeightProfile[] = [
  WEB_MIXED_PROFILE,
  UPLOAD_HEAVY_PROFILE,
  COMPUTE_HEAVY_PROFILE,
];

export const PRESET_TRAFFIC_WEIGHT_NAMES = new Set(TRAFFIC_WEIGHT_PRESETS.map((profile) => profile.name));

/** Presets are built-in; saving under a preset name creates a suffixed custom copy. */
/** Resolves a trimmed profile name, suffixing preset names to avoid overwriting them. */
export const resolveTrafficWeightProfileName = (name: string): string => {
  const trimmed = name.trim();
  return PRESET_TRAFFIC_WEIGHT_NAMES.has(trimmed) ? `${trimmed} Custom` : trimmed;
};

/** Combines built-in presets with saved custom profiles, dropping duplicate preset names. */
export const mergeTrafficWeightProfiles = (saved: TrafficWeightProfile[]): TrafficWeightProfile[] => {
  const customProfiles = saved.filter((profile) => !PRESET_TRAFFIC_WEIGHT_NAMES.has(profile.name));
  return [...TRAFFIC_WEIGHT_PRESETS, ...customProfiles];
};

/** Creates a deep copy of a weight profile and all of its entries. */
export const cloneTrafficWeightProfile = (profile: TrafficWeightProfile): TrafficWeightProfile => ({
  ...profile,
  entries: profile.entries.map((entry) => ({ ...entry })),
});

/** Creates a new randomized custom weight profile draft. */
export const createCustomTrafficWeightProfile = (): TrafficWeightProfile => ({
  name: `Custom Mix ${Math.floor(safeRandom() * 900 + 100)}`,
  entries: [
    createTrafficWeightEntry('Read / Login', 0.7, 1),
    createTrafficWeightEntry('Light Action', 0.2, 3),
    createTrafficWeightEntry('Upload / KTP Record', 0.1, 6),
  ],
});
