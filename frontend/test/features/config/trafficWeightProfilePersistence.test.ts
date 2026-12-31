import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildTrafficWeightProfile,
  deleteTrafficWeightProfileSafely,
  loadTrafficWeightProfiles,
  normalizeTrafficWeightProfile,
  saveTrafficWeightProfileSafely,
} from '@/features/config/trafficWeightProfilePersistence';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';
import type { TrafficWeightProfile } from '@/types';

describe('trafficWeightProfilePersistence edge cases', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('drops non-object entries while normalizing stored profiles', () => {
    const normalized = normalizeTrafficWeightProfile({
      name: 'Mixed Entries',
      entries: [
        null,
        'not-an-entry',
        { label: 'Read', probability: 0.4, weight: 2 },
      ],
    });

    expect(normalized).toEqual({
      name: 'Mixed Entries',
      entries: [{ id: 'tw-loaded-2-4', label: 'Read', probability: 0.4, weight: 2 }],
    });
  });

  it('builds sanitized profiles and drops entries without positive probability', () => {
    const built = buildTrafficWeightProfile('  Trimmed  ', [
      { id: 'e1', label: '  Read  ', probability: 0.5, weight: Number.NaN },
      { id: 'e2', label: '   ', probability: 2, weight: 3 },
      { id: 'e3', label: 'Dropped', probability: 0, weight: 1 },
      { id: 'e4', label: 'Invalid', probability: Number.NaN, weight: -5 },
    ]);

    expect(built.name).toBe('Trimmed');
    expect(built.entries).toEqual([
      { id: 'e1', label: 'Read', probability: 0.5, weight: 0 },
      { id: 'e2', label: 'Request', probability: 1, weight: 3 },
    ]);
    expect(typeof built.timestamp).toBe('number');
  });

  it('normalizes profiles with non-string labels and non-array entries', () => {
    expect(normalizeTrafficWeightProfile({ name: 'No Entries', entries: 'invalid' })).toEqual({
      name: 'No Entries',
      entries: [],
    });
    expect(
      normalizeTrafficWeightProfile({
        name: 'Bad Label',
        entries: [{ label: 42, probability: 0.5, weight: 1 }],
      })
    ).toEqual({
      name: 'Bad Label',
      entries: [],
    });
  });

  it('returns safe fallbacks when load, save, or delete fails', async () => {
    const profile: TrafficWeightProfile = {
      name: 'Broken Weight',
      entries: [{ id: 'tw-1', label: 'Read', probability: 1, weight: 1 }],
    };
    vi.spyOn(gateway, 'getTrafficWeightProfiles')
      .mockResolvedValueOnce(null as any)
      .mockRejectedValueOnce(new Error('load failed'));
    vi.spyOn(gateway, 'saveTrafficWeightProfile').mockRejectedValueOnce(new Error('save failed'));
    vi.spyOn(gateway, 'deleteTrafficWeightProfile').mockRejectedValueOnce(new Error('delete failed'));

    await expect(loadTrafficWeightProfiles()).resolves.toEqual([]);
    await expect(loadTrafficWeightProfiles()).resolves.toEqual([]);
    await expect(saveTrafficWeightProfileSafely(profile)).resolves.toBe(false);
    await expect(deleteTrafficWeightProfileSafely(profile.name)).resolves.toBe(false);
  });
});
