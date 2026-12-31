import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';
import {
  cleanupRenamedInternetProfile,
  loadInternetProfiles,
} from '@/features/config/internetProfilePersistence';

describe('internetProfilePersistence', () => {
  const setupGateway = () => {
    const gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    return gateway;
  };

  afterEach(() => {
    resetBackendGateway();
    vi.restoreAllMocks();
  });

  it('loads saved profiles and normalizes legacy daily profiles to hourly data', async () => {
    const gateway = setupGateway();
    vi.spyOn(gateway, 'getInternetProfiles').mockResolvedValueOnce([
      { name: 'Hourly', hourly: { '00:00': 100 }, timestamp: 1 },
      { name: 'Legacy', daily: { '00:00': 10, '01:00': 20 }, timestamp: 2 },
    ] as any);

    const profiles = await loadInternetProfiles();

    expect(profiles).toHaveLength(2);
    expect(profiles[0].hourly).toEqual({ '00:00': 100 });
    expect(profiles[1].hourly['00:00']).toBe(10);
    expect(profiles[1].hourly['01:00']).toBe(20);
  });

  it('returns an empty list when the saved profiles payload is not an array', async () => {
    const gateway = setupGateway();
    vi.spyOn(gateway, 'getInternetProfiles').mockResolvedValueOnce('not-an-array' as any);

    await expect(loadInternetProfiles()).resolves.toEqual([]);
  });

  it('returns an empty list when loading saved profiles throws', async () => {
    const gateway = setupGateway();
    vi.spyOn(gateway, 'getInternetProfiles').mockRejectedValueOnce(new Error('disk failure'));

    await expect(loadInternetProfiles()).resolves.toEqual([]);
  });

  it('skips deleting the old profile when both names map to the same storage key', async () => {
    const gateway = setupGateway();
    const deleteSpy = vi.spyOn(gateway, 'deleteInternetProfile');

    await cleanupRenamedInternetProfile('My Profile', 'my_profile');

    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('deletes the previous profile when it has a distinct storage key', async () => {
    const gateway = setupGateway();
    const deleteSpy = vi.spyOn(gateway, 'deleteInternetProfile').mockResolvedValueOnce(true);

    await cleanupRenamedInternetProfile('Old Profile', 'New Profile');

    expect(deleteSpy).toHaveBeenCalledWith('Old Profile');
  });
});
