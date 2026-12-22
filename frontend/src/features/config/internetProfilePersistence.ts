import { HOURS_OF_DAY, type InternetProfileItem } from '@/features/ui/kubechart';
import { getBackendGateway } from '@/gateway';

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

export const buildInternetProfile = (
  name: string,
  hourly: Record<string, number>
): InternetProfileItem => ({
  name: name.trim(),
  hourly: { ...hourly },
  timestamp: Date.now()
});

export const saveInternetProfileSafely = async (profile: InternetProfileItem): Promise<void> => {
  try {
    await getBackendGateway().saveInternetProfile(
      profile.name,
      JSON.stringify(profile)
    );
  } catch {
    // Fallback
  }
};

export const deleteInternetProfileSafely = async (name: string): Promise<void> => {
  try {
    await getBackendGateway().deleteInternetProfile(name);
  } catch {
    // Fallback
  }
};
