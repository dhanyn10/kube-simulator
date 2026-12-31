import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildCombinedProfile,
  deleteCombinedProfileSafely,
  loadCombinedProfiles,
  saveCombinedProfileSafely,
} from '@/features/config/combinedProfilePersistence';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';
import type { CombinedProfile } from '@/types';

describe('combinedProfilePersistence failure fallbacks', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('returns an empty list when loading yields a non-array or throws', async () => {
    vi.spyOn(gateway, 'getCombinedProfiles')
      .mockResolvedValueOnce(null as any)
      .mockRejectedValueOnce(new Error('load failed'));

    await expect(loadCombinedProfiles()).resolves.toEqual([]);
    await expect(loadCombinedProfiles()).resolves.toEqual([]);
  });

  it('returns false when saving or deleting throws', async () => {
    const profile: CombinedProfile = {
      name: 'Broken Save',
      trafficProfile: { name: 'Traffic', hourly: { '00:00': 100 } },
      weightProfile: {
        name: 'Weight',
        entries: [{ id: 'tw-1', label: 'Read', probability: 1, weight: 1 }],
      },
    };
    vi.spyOn(gateway, 'saveCombinedProfile').mockRejectedValueOnce(new Error('save failed'));
    vi.spyOn(gateway, 'deleteCombinedProfile').mockRejectedValueOnce(new Error('delete failed'));

    await expect(saveCombinedProfileSafely(profile)).resolves.toBe(false);
    await expect(deleteCombinedProfileSafely(profile.name)).resolves.toBe(false);
  });

  it('preserves daily traffic snapshots and numeric timestamps when building combined profiles', () => {
    const built = buildCombinedProfile(
      '  Combo  ',
      {
        name: 'Traffic',
        hourly: { '00:00': 100 },
        daily: { '00:00': 50 },
        timestamp: 123,
      },
      {
        name: 'Weight',
        entries: [{ id: 'tw-1', label: 'Read', probability: 1, weight: 1 }],
      }
    );

    expect(built.name).toBe('Combo');
    expect(built.trafficProfile).toEqual({
      name: 'Traffic',
      hourly: { '00:00': 100 },
      daily: { '00:00': 50 },
      timestamp: 123,
    });
  });
});
