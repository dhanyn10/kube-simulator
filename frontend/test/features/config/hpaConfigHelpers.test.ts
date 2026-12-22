import { describe, it, expect, vi } from 'vitest';
import * as resourceLimitItems from '@/features/workload/resourceLimitItems';
import {
  clampReplicaRange,
  HPA_DEFAULT_MAX_REPLICAS,
  HPA_TARGET_MAX_PERCENT,
  HPA_TARGET_MIN_PERCENT,
  resolveMissingLimits,
} from '@/features/config/hpaConfigHelpers';

describe('hpaConfigHelpers', () => {
  describe('clampReplicaRange', () => {
    it('never re-applies the creation default while editing', () => {
      expect(HPA_DEFAULT_MAX_REPLICAS).toBe(10);
      expect(clampReplicaRange(2, 0)).toEqual({ minReplicas: 2, maxReplicas: 2 });
    });

    it('raises max when min moves above it', () => {
      expect(clampReplicaRange(8, 2)).toEqual({ minReplicas: 8, maxReplicas: 8 });
    });

    it('lowers min when max moves below it', () => {
      expect(clampReplicaRange(5, 2, 'max')).toEqual({ minReplicas: 2, maxReplicas: 2 });
    });

    it('never allows a min below 1', () => {
      expect(clampReplicaRange(0, 5)).toEqual({ minReplicas: 1, maxReplicas: 5 });
    });

    it('normalizes fractional inputs', () => {
      expect(clampReplicaRange(2.8, 6.4)).toEqual({ minReplicas: 2, maxReplicas: 6 });
    });
  });

  describe('resolveMissingLimits', () => {
    it('fills both limits from requests when available', () => {
      expect(resolveMissingLimits({ cpuRequest: '200m', memoryRequest: '128Mi' } as any)).toEqual({
        cpuLimit: '200m',
        memoryLimit: '128Mi',
      });
    });

    it('falls back to safe defaults when requests are absent', () => {
      expect(resolveMissingLimits()).toEqual({
        cpuRequest: '500m',
        cpuLimit: '500m',
        memoryRequest: '256Mi',
        memoryLimit: '256Mi',
      });
    });

    it('fills the missing request as well as the missing limit', () => {
      expect(resolveMissingLimits({ cpuLimit: '500m', memoryRequest: '128Mi' } as any)).toEqual({
        cpuRequest: '500m',
        memoryLimit: '128Mi',
      });
    });

    it('fills requests when only limits already exist', () => {
      expect(resolveMissingLimits({ cpuLimit: '500m', memoryLimit: '256Mi' } as any)).toEqual({
        cpuRequest: '500m',
        memoryRequest: '256Mi',
      });
    });

    it('raises a limit that is below its request', () => {
      expect(resolveMissingLimits({
        cpuRequest: '800m',
        cpuLimit: '500m',
        memoryRequest: '128Mi',
        memoryLimit: '256Mi',
      } as any)).toEqual({ cpuLimit: '800m' });
    });

    it('treats parser results without a value as zero when comparing requests and limits', () => {
      const cpuSpy = vi.spyOn(resourceLimitItems, 'parseCpuQuantity').mockReturnValue({});
      const memorySpy = vi.spyOn(resourceLimitItems, 'parseMemoryQuantity').mockReturnValue({});

      try {
        // Both parsers report no error and no value, so the comparison must
        // fall back to 0 and therefore not raise either limit.
        expect(resolveMissingLimits({
          cpuRequest: '800m',
          cpuLimit: '500m',
          memoryRequest: '128Mi',
          memoryLimit: '256Mi',
        } as any)).toEqual({});
      } finally {
        cpuSpy.mockRestore();
        memorySpy.mockRestore();
      }
    });
  });

  it('keeps target percentages in the same 1-100 range as the modal', () => {
    expect(HPA_TARGET_MIN_PERCENT).toBe(1);
    expect(HPA_TARGET_MAX_PERCENT).toBe(100);
  });
});
