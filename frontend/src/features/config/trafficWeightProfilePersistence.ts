import type { TrafficWeightEntry, TrafficWeightProfile } from '@/types';
import { getBackendGateway } from '@/gateway';

/** Converts a value to a finite number, returning the fallback otherwise. */
const toFiniteNumber = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** Validates and normalizes one stored weight entry, or returns null if invalid. */
const normalizeEntry = (raw: any, index: number): TrafficWeightEntry | null => {
  if (!raw || typeof raw !== 'object') return null;
  const label = typeof raw.label === 'string' ? raw.label.trim() : '';
  const probability = toFiniteNumber(raw.probability, -1);
  const weight = toFiniteNumber(raw.weight, -1);
  if (!label || probability <= 0 || weight < 0) return null;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : `tw-loaded-${index}-${label.length}`;
  return { id, label, probability: Math.min(1, probability), weight };
};

/** Validates and normalizes a stored traffic weight profile payload. */
export const normalizeTrafficWeightProfile = (raw: any): TrafficWeightProfile | null => {
  if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const sourceEntries = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = sourceEntries
    .map(normalizeEntry)
    .filter((entry: TrafficWeightEntry | null): entry is TrafficWeightEntry => Boolean(entry));

  return {
    name: raw.name.trim(),
    entries,
    ...(typeof raw.timestamp === 'number' ? { timestamp: raw.timestamp } : {}),
  };
};

/** Builds a sanitized traffic weight profile with a save timestamp. */
export const buildTrafficWeightProfile = (
  name: string,
  entries: TrafficWeightEntry[]
): TrafficWeightProfile => ({
  name: name.trim(),
  entries: entries
    .map((entry) => ({
      id: entry.id,
      label: entry.label.trim() || 'Request',
      probability: Math.max(0, Math.min(1, toFiniteNumber(entry.probability, 0))),
      weight: Math.max(0, toFiniteNumber(entry.weight, 0)),
    }))
    .filter((entry) => entry.probability > 0),
  timestamp: Date.now(),
});

/** Persists a weight profile and returns false instead of throwing on failure. */
export const saveTrafficWeightProfileSafely = async (profile: TrafficWeightProfile): Promise<boolean> => {
  try {
    return await getBackendGateway().saveTrafficWeightProfile(profile.name, JSON.stringify(profile));
  } catch {
    return false;
  }
};

/** Deletes a weight profile by name and returns false instead of throwing on failure. */
export const deleteTrafficWeightProfileSafely = async (name: string): Promise<boolean> => {
  try {
    return await getBackendGateway().deleteTrafficWeightProfile(name);
  } catch {
    return false;
  }
};

/** Loads and normalizes saved weight profiles, returning an empty list on failure. */
export const loadTrafficWeightProfiles = async (): Promise<TrafficWeightProfile[]> => {
  try {
    const saved = await getBackendGateway().getTrafficWeightProfiles();
    if (!Array.isArray(saved)) return [];
    return saved
      .map((profile) => normalizeTrafficWeightProfile(profile))
      .filter((profile): profile is TrafficWeightProfile => Boolean(profile));
  } catch {
    return [];
  }
};
