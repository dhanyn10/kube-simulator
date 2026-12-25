import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Node } from '@xyflow/react';
import * as utils from '@/lib/utils';
import { calculateInternetWeightedTraffic } from '@/features/simulation/simulationTrafficWeight';
import { calculateIncomingTraffic, updateInternetTraffic } from '@/features/simulation/simulationTraffic';
import type { SimulationContext } from '@/features/simulation';
import type { TrafficWeightProfile } from '@/types';

const webMixed: TrafficWeightProfile = {
  name: 'Web Mixed',
  entries: [
    { id: 'read', label: 'Read / Login', probability: 0.7, weight: 1 },
    { id: 'action', label: 'Light Action', probability: 0.2, weight: 3 },
    { id: 'upload', label: 'Upload / KTP', probability: 0.1, weight: 6 },
  ],
};

const makeInternet = (profile?: TrafficWeightProfile): Node => ({
  id: 'net-1',
  type: 'Internet',
  position: { x: 0, y: 0 },
  data: {
    currentTraffic: 1000,
    ...(profile ? { trafficWeightProfile: profile } : {}),
  },
});

describe('Internet traffic weight profile', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('multiplies raw Internet traffic by the randomly selected weight', () => {
    const internet = makeInternet(webMixed);

    vi.spyOn(utils, 'safeRandom').mockReturnValue(0.1);
    expect(calculateInternetWeightedTraffic(internet, 1000)).toEqual({
      weight: 1,
      weightedTraffic: 1000,
    });

    vi.spyOn(utils, 'safeRandom').mockReturnValue(0.75);
    expect(calculateInternetWeightedTraffic(internet, 1000)).toEqual({
      weight: 3,
      weightedTraffic: 3000,
    });

    vi.spyOn(utils, 'safeRandom').mockReturnValue(0.95);
    expect(calculateInternetWeightedTraffic(internet, 1000)).toEqual({
      weight: 6,
      weightedTraffic: 6000,
    });
  });

  it('leaves Internet traffic unchanged without a weight profile', () => {
    const randomSpy = vi.spyOn(utils, 'safeRandom');
    expect(calculateInternetWeightedTraffic(makeInternet(), 1200)).toEqual({
      weight: 1,
      weightedTraffic: 1200,
    });
    expect(randomSpy).not.toHaveBeenCalled();
  });

  it('returns zero weighted traffic when raw traffic is zero', () => {
    const randomSpy = vi.spyOn(utils, 'safeRandom');
    expect(calculateInternetWeightedTraffic(makeInternet(webMixed), 0)).toEqual({
      weight: 1,
      weightedTraffic: 0,
    });
    expect(randomSpy).not.toHaveBeenCalled();
  });

  it('combines traffic volume profile and weight profile before load balancing', () => {
    const internet: Node = {
      id: 'net-1',
      type: 'Internet',
      position: { x: 0, y: 0 },
      data: {
        currentMinuteIndex: 0,
        profileTicks: 0,
        connectionProfile: { hourly: { '00:01': 1000 } },
        trafficWeightProfile: webMixed,
      },
    };
    const dep1: Node = {
      id: 'dep-1',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { status: 'ready' },
    };
    const dep2: Node = {
      id: 'dep-2',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { status: 'ready' },
    };
    const edge = { id: 'e1', source: 'net-1', target: 'dep-1', data: {} } as any;

    const ctx = {
      ticks: 10,
      nodes: [internet, dep1, dep2],
      updatedNodes: [internet, dep1, dep2],
      nodeMap: new Map([
        ['net-1', internet],
        ['dep-1', dep1],
        ['dep-2', dep2],
      ]),
      internetNodes: [internet],
      internetReachableMap: new Map([['net-1', new Set(['dep-1', 'dep-2'])]]),
      childPodMap: new Map(),
      edgeMap: new Map([['net-1', [edge]]]),
      nodeIndexMap: new Map([['net-1', 0]]),
      get: () => ({ simulationSpeed: 1 }),
    } as unknown as SimulationContext;

    vi.spyOn(utils, 'safeRandom').mockReturnValue(0.95);
    const tick = updateInternetTraffic(internet, ctx);

    expect(tick.traffic).toBe(1000);
    expect(tick.weight).toBe(6);
    expect(tick.weightedTraffic).toBe(6000);
    expect(ctx.internetNodes?.[0].data.currentTrafficWeight).toBe(6);
    expect(ctx.internetNodes?.[0].data.currentWeightedTraffic).toBe(6000);
    expect(ctx.internetNodes?.[0].data.currentTraffic).toBe(1000);

    // 6000 weighted req/min split across 2 reachable workloads => 3000 each.
    expect(calculateIncomingTraffic(dep1, ctx).traffic).toBe(3000);
    expect(calculateIncomingTraffic(dep2, ctx).traffic).toBe(3000);
  });
});
