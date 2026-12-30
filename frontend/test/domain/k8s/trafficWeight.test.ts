import { describe, it, expect } from 'vitest';
import type { TrafficWeightProfile } from '@/types';
import {
  DEFAULT_TRAFFIC_WEIGHT,
  applyTrafficWeight,
  calculateExpectedTrafficWeight,
  selectTrafficWeight,
} from '@/domain/k8s/trafficWeight';

const profile: TrafficWeightProfile = {
  name: 'Web Mixed',
  entries: [
    { id: 'read', label: 'Read / Login', probability: 0.7, weight: 1 },
    { id: 'action', label: 'Light Action', probability: 0.2, weight: 3 },
    { id: 'upload', label: 'Upload / KTP', probability: 0.1, weight: 6 },
  ],
};

describe('trafficWeight domain helper', () => {
  it('calculates the probability-weighted average multiplier', () => {
    // 0.7*1 + 0.2*3 + 0.1*6 = 1.9
    expect(calculateExpectedTrafficWeight(profile)).toBeCloseTo(1.9);
    expect(calculateExpectedTrafficWeight(null)).toBe(DEFAULT_TRAFFIC_WEIGHT);
    expect(calculateExpectedTrafficWeight({ name: 'Empty', entries: [] })).toBe(DEFAULT_TRAFFIC_WEIGHT);
  });

  it('normalizes unnormalized probabilities', () => {
    const custom: TrafficWeightProfile = {
      name: 'Raw 70/20/10 as 7/2/1',
      entries: [
        { id: 'a', label: 'A', probability: 7, weight: 1 },
        { id: 'b', label: 'B', probability: 2, weight: 3 },
        { id: 'c', label: 'C', probability: 1, weight: 6 },
      ],
    };
    expect(calculateExpectedTrafficWeight(custom)).toBeCloseTo(1.9);
    expect(selectTrafficWeight(custom, 0.69)).toBe(1);
    expect(selectTrafficWeight(custom, 0.75)).toBe(3);
    expect(selectTrafficWeight(custom, 0.95)).toBe(6);
  });

  it('picks entries by cumulative probability', () => {
    expect(selectTrafficWeight(profile, 0)).toBe(1);
    expect(selectTrafficWeight(profile, 0.699)).toBe(1);
    expect(selectTrafficWeight(profile, 0.701)).toBe(3);
    expect(selectTrafficWeight(profile, 0.899)).toBe(3);
    expect(selectTrafficWeight(profile, 0.901)).toBe(6);
    expect(selectTrafficWeight(profile, 0.9999)).toBe(6);
  });

  it('ignores invalid entries and falls back to weight 1 when none remain', () => {
    const broken = {
      name: 'Broken',
      entries: [
        { id: 'bad-p', label: 'Bad P', probability: 0, weight: 4 },
        { id: 'bad-w', label: 'Bad W', probability: 0.5, weight: -1 },
        { id: 'nan', label: 'NaN', probability: Number.NaN, weight: 2 },
      ],
    } as unknown as TrafficWeightProfile;
    expect(selectTrafficWeight(broken, 0.5)).toBe(1);
    expect(applyTrafficWeight(1000, broken, 0.5)).toBe(1000);
  });

  it('applies the selected multiplier to incoming traffic', () => {
    expect(applyTrafficWeight(1000, profile, 0.1)).toBe(1000);
    expect(applyTrafficWeight(1000, profile, 0.8)).toBe(3000);
    expect(applyTrafficWeight(1000, profile, 0.95)).toBe(6000);
    expect(applyTrafficWeight(333, profile, 0.8)).toBe(999);
    expect(applyTrafficWeight(0, profile, 0.95)).toBe(0);
    expect(applyTrafficWeight(500, null, 0.95)).toBe(500);
  });

  it('clamps out-of-range random values safely', () => {
    expect(selectTrafficWeight(profile, -1)).toBe(1);
    expect(selectTrafficWeight(profile, 2)).toBe(6);
    expect(selectTrafficWeight(profile, Number.NaN)).toBe(1);
  });

  it('falls back to the last entry when floating-point cumulative probability stays below the clamped random value', () => {
    const equalEntries: TrafficWeightProfile = {
      name: 'Seven Equal',
      entries: Array.from({ length: 7 }, (_, index) => ({
        id: `entry-${index}`,
        label: `Entry ${index}`,
        probability: 1,
        weight: index + 1,
      })),
    };
    expect(selectTrafficWeight(equalEntries, 1)).toBe(7);
  });
});
