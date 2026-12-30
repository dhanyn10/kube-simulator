import { HOURS_OF_DAY, type InternetProfileItem } from '@/features/ui/kubechart';
import { getBackendGateway } from '@/gateway';
import { ECOMMERCE_PROFILE } from './internetProfileGenerators';
import { hasSameProfileStorageKey } from './profileStorageKey';

/** Built-in profile names are always rendered from code and must never be deleted. */
export const isProtectedInternetProfileName = (name: string): boolean =>
  name === ECOMMERCE_PROFILE.name;

/** Normalizes hourly or legacy daily profile data into an hourly profile. */
export const normalizeInternetProfile = (p: any): InternetProfileItem => {
  if (p.hourly && Object.keys(p.hourly).length > 0) {
    return p as InternetProfileItem;
  }
  // Backward compatibility for legacy daily profiles
  const hourly: Record<string, number> = {};
  const legacyValues = p.daily ? Object.values(p.daily) as number[] : [];
  HOURS_OF_DAY.forEach((hour, idx) => {
    hourly[hour] = legacyValues[idx % Math.max(1, legacyValues.length)] || 1000;
  });
  return { name: p.name, hourly, timestamp: p.timestamp };
};

/** Loads and normalizes saved Internet profiles, returning an empty list on failure. */
export const loadInternetProfiles = async (): Promise<InternetProfileItem[]> => {
  try {
    const saved = await getBackendGateway().getInternetProfiles();
    if (!Array.isArray(saved)) return [];
    return saved.map((profile) => normalizeInternetProfile(profile));
  } catch {
    return [];
  }
};

/** Builds a trimmed Internet profile with a copied hourly map and timestamp. */
export const buildInternetProfile = (
  name: string,
  hourly: Record<string, number>
): InternetProfileItem => ({
  name: name.trim(),
  hourly: { ...hourly },
  timestamp: Date.now()
});

/** Persists an Internet profile and returns false instead of throwing on failure. */
export const saveInternetProfileSafely = async (profile: InternetProfileItem): Promise<boolean> => {
  try {
    return await getBackendGateway().saveInternetProfile(
      profile.name,
      JSON.stringify(profile)
    );
  } catch {
    return false;
  }
};

/** Deletes an Internet profile by name and returns false instead of throwing on failure. */
export const deleteInternetProfileSafely = async (name: string): Promise<boolean> => {
  try {
    return await getBackendGateway().deleteInternetProfile(name);
  } catch {
    return false;
  }
};

/**
 * Deletes the previous profile file after a successful rename, skipping
 * built-in profiles that are not stored on disk.
 */
export const cleanupRenamedInternetProfile = async (
  previousName: string,
  newName: string
): Promise<void> => {
  if (!previousName || previousName === newName) return;
  if (isProtectedInternetProfileName(previousName)) return;
  // Same sanitized filename means the save overwrote the old file already.
  if (hasSameProfileStorageKey(previousName, newName)) return;
  await deleteInternetProfileSafely(previousName);
};
