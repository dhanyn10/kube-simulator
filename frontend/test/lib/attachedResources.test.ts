import { describe, it, expect } from 'vitest';
import {
  ATTACHED_RESOURCE_KEYS,
  EMPTY_ATTACHED_RESOURCE_PATCH,
  buildAttachedResourceClearPatch,
  hasAttachedResourceChange,
  pickAttachedResourceValues,
} from '@/features/workload/attachedResources';

describe('attachedResources', () => {
  it('keeps every attached field on its own value', () => {
    const patch = pickAttachedResourceValues({
      roles: [{ name: 'admin' }],
      configMaps: [{ name: 'cm' }],
      hpas: [{ name: 'hpa' }],
      resourceLimits: [{ id: 'rl-1', name: 'standard' }],
      resourceLimitItemId: 'rl-1',
      resourceLimitOverrides: { cpuRequest: '300m' },
    });

    expect(patch.roles).toEqual([{ name: 'admin' }]);
    expect(patch.configMaps).toEqual([{ name: 'cm' }]);
    expect(patch.hpas).toEqual([{ name: 'hpa' }]);
    expect(patch.resourceLimits).toEqual([{ id: 'rl-1', name: 'standard' }]);
    expect(patch.resourceLimitItemId).toBe('rl-1');
    expect(patch.resourceLimitOverrides).toEqual({ cpuRequest: '300m' });
  });

  it('ignores fields that are not attached resources', () => {
    expect(pickAttachedResourceValues({ label: 'web', image: 'nginx' })).toEqual({});
  });

  it('clears companion reference fields when the attachment is removed', () => {
    expect(buildAttachedResourceClearPatch({ resourceLimits: [{ id: 'rl-1' }] })).toEqual({
      resourceLimits: undefined,
      resourceLimitItemId: undefined,
      resourceLimitOverrides: undefined,
    });
  });

  it('detects changes to companion reference fields', () => {
    expect(hasAttachedResourceChange({ resourceLimitItemId: 'rl-1' })).toBe(true);
    expect(hasAttachedResourceChange({ label: 'web' })).toBe(false);
  });

  it('exposes one empty patch for every attached key', () => {
    expect(Object.keys(EMPTY_ATTACHED_RESOURCE_PATCH).sort()).toEqual([...ATTACHED_RESOURCE_KEYS].sort());
    expect(Object.values(EMPTY_ATTACHED_RESOURCE_PATCH).every((value) => value === undefined)).toBe(true);
  });
});
