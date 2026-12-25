import type { TrafficWeightEntry, TrafficWeightProfile } from '@/types';

interface NormalizedWeightEntry {
  weight: number;
  probability: number;
}

export const DEFAULT_TRAFFIC_WEIGHT = 1;

/**
 * Returns usable entries with finite positive probabilities and finite weights,
 * normalized so their probabilities sum to 1.
 */
const getNormalizedEntries = (profile?: TrafficWeightProfile | null): NormalizedWeightEntry[] => {
  if (!profile || !Array.isArray(profile.entries)) return [];

  const valid = profile.entries
    .filter((entry): entry is TrafficWeightEntry => Boolean(entry))
    .map((entry) => ({
      probability: Number(entry.probability),
      weight: Number(entry.weight),
    }))
    .filter((entry) => Number.isFinite(entry.probability) && entry.probability > 0 &&
      Number.isFinite(entry.weight) && entry.weight >= 0);

  const total = valid.reduce((sum, entry) => sum + entry.probability, 0);
  if (total <= 0) return [];
  return valid.map((entry) => ({ ...entry, probability: entry.probability / total }));
};

/**
 * Computes the probability-weighted average multiplier for a profile.
 * Returns 1 when no valid entries exist.
 */
export const calculateExpectedTrafficWeight = (profile?: TrafficWeightProfile | null): number => {
  const entries = getNormalizedEntries(profile);
  if (entries.length === 0) return DEFAULT_TRAFFIC_WEIGHT;
  return entries.reduce((sum, entry) => sum + entry.probability * entry.weight, 0);
};

/**
 * Selects one request mix weight using the entry probabilities.
 * `random` is expected in `[0, 1)`; pass `safeRandom()` from application code.
 */
export const selectTrafficWeight = (
  profile: TrafficWeightProfile | null | undefined,
  random: number
): number => {
  const entries = getNormalizedEntries(profile);
  if (entries.length === 0) return DEFAULT_TRAFFIC_WEIGHT;

  const safeRandom = Number.isFinite(random) ? Math.min(Math.max(random, 0), 1 - Number.EPSILON) : 0;
  let cumulative = 0;
  for (const entry of entries) {
    cumulative += entry.probability;
    if (safeRandom < cumulative) return entry.weight;
  }
  return entries[entries.length - 1].weight;
};

/**
 * Applies a traffic weight profile to incoming workload traffic.
 * Returns the original traffic when no profile is applied.
 */
export const applyTrafficWeight = (
  incomingTraffic: number,
  profile: TrafficWeightProfile | null | undefined,
  random: number
): number => {
  if (!profile || incomingTraffic <= 0) return incomingTraffic;
  if (getNormalizedEntries(profile).length === 0) return incomingTraffic;

  const weight = selectTrafficWeight(profile, random);
  return Math.round(incomingTraffic * weight);
};
