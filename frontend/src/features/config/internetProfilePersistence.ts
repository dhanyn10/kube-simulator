import { HOURS_OF_DAY, type InternetProfileItem } from '@/features/ui/kubechart';
import { getBackendGateway } from '@/gateway';
import { ECOMMERCE_PROFILE } from './internetProfileGenerators';

/** Built-in profile names are always rendered from code and must never be deleted. */
export const isProtectedInternetProfileName = (name: string): boolean =>
  name === ECOMMERCE_PROFILE.name;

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

export const loadInternetProfiles = async (): Promise<InternetProfileItem[]> => {
  try {
    const saved = await getBackendGateway().getInternetProfiles();
    if (!Array.isArray(saved)) return [];
    return saved.map((profile) => normalizeInternetProfile(profile));
  } catch {
    return [];
  }
};

export const buildInternetProfile = (
  name: string,
  hourly: Record<string, number>
): InternetProfileItem => ({
  name: name.trim(),
  hourly: { ...hourly },
  timestamp: Date.now()
});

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
  await deleteInternetProfileSafely(previousName);
};
