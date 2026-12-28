import type { CombinedProfile, TrafficWeightProfile } from '@/types';
import type { InternetProfileItem } from '@/features/ui/kubechart';
import { getBackendGateway } from '@/gateway';
import { normalizeInternetProfile } from './internetProfilePersistence';
import {
  normalizeTrafficWeightProfile,
} from './trafficWeightProfilePersistence';
import { cloneTrafficWeightProfile } from './trafficWeightProfilePresets';

/** Creates a deep-enough copy of a traffic snapshot so saved profiles stay frozen. */
const cloneTrafficSnapshot = (profile: InternetProfileItem): InternetProfileItem => ({
  name: profile.name.trim(),
  hourly: { ...profile.hourly },
  ...(profile.daily ? { daily: { ...profile.daily } } : {}),
  ...(typeof profile.timestamp === 'number' ? { timestamp: profile.timestamp } : {}),
});

/**
 * Validates and normalizes a raw combined profile payload loaded from storage.
 * Returns null when the name, traffic snapshot, or weight profile is invalid.
 */
export const normalizeCombinedProfile = (raw: any): CombinedProfile | null => {
  if (!raw || typeof raw.name !== 'string' || !raw.name.trim()) return null;

  const rawTraffic = raw.trafficProfile;
  if (!rawTraffic || typeof rawTraffic.name !== 'string' || !rawTraffic.name.trim()) return null;
  const traffic = normalizeInternetProfile(rawTraffic);
  const weight = normalizeTrafficWeightProfile(raw.weightProfile);
  if (!weight) return null;

  return {
    name: raw.name.trim(),
    trafficProfile: cloneTrafficSnapshot(traffic),
    weightProfile: cloneTrafficWeightProfile(weight),
    ...(typeof raw.timestamp === 'number' ? { timestamp: raw.timestamp } : {}),
  };
};

/** Builds a new combined profile with cloned snapshots and a save timestamp. */
export const buildCombinedProfile = (
  name: string,
  trafficProfile: InternetProfileItem,
  weightProfile: TrafficWeightProfile
): CombinedProfile => ({
  name: name.trim(),
  trafficProfile: cloneTrafficSnapshot(trafficProfile),
  weightProfile: cloneTrafficWeightProfile(weightProfile),
  timestamp: Date.now(),
});

/** Loads and normalizes saved combined profiles, returning an empty list on failure. */
export const loadCombinedProfiles = async (): Promise<CombinedProfile[]> => {
  try {
    const saved = await getBackendGateway().getCombinedProfiles();
    if (!Array.isArray(saved)) return [];
    return saved
      .map((profile) => normalizeCombinedProfile(profile))
      .filter((profile): profile is CombinedProfile => Boolean(profile));
  } catch {
    return [];
  }
};

/** Persists a combined profile and returns false instead of throwing on failure. */
export const saveCombinedProfileSafely = async (profile: CombinedProfile): Promise<boolean> => {
  try {
    return await getBackendGateway().saveCombinedProfile(profile.name, JSON.stringify(profile));
  } catch {
    return false;
  }
};

/** Deletes a combined profile by name and returns false instead of throwing on failure. */
export const deleteCombinedProfileSafely = async (name: string): Promise<boolean> => {
  try {
    return await getBackendGateway().deleteCombinedProfile(name);
  } catch {
    return false;
  }
};
