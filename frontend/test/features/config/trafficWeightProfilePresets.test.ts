import { describe, it, expect } from 'vitest';
import { resolveTrafficWeightProfileName } from '@/features/config/trafficWeightProfilePresets';

describe('trafficWeightProfilePresets', () => {
  it('suffixes preset names to create a custom copy', () => {
    expect(resolveTrafficWeightProfileName('Web Mixed')).toBe('Web Mixed Custom');
  });
});
