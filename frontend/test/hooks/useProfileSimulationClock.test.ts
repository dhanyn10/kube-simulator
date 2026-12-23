import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useProfileSimulationClock } from '@/hooks/useProfileSimulationClock';
import {
  resetProfileSimulationClock,
  setProfileSimulationClock,
} from '@/store/simulationClock';

describe('useProfileSimulationClock', () => {
  const selectedNode = {
    id: 'net-1',
    data: {
      currentHourIndex: 1,
      currentMinuteIndex: 70,
      currentTraffic: 300,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetProfileSimulationClock();
  });

  it('falls back to node data when no matching clock exists', () => {
    const { result } = renderHook(() => useProfileSimulationClock(false, selectedNode));
    expect(result.current).toEqual({
      currentHourIndex: 1,
      currentMinuteIndex: 70,
      currentTraffic: 300,
    });
  });

  it('uses the matching clock store in attached mode as well as detached', () => {
    setProfileSimulationClock({
      nodeId: 'net-1',
      currentHourIndex: 3,
      currentMinuteIndex: 190,
      currentTraffic: 900,
    });

    const attached = renderHook(() => useProfileSimulationClock(false, selectedNode));
    expect(attached.result.current).toEqual({
      currentHourIndex: 3,
      currentMinuteIndex: 190,
      currentTraffic: 900,
    });

    const detached = renderHook(() => useProfileSimulationClock(true, selectedNode));
    expect(detached.result.current).toEqual({
      currentHourIndex: 3,
      currentMinuteIndex: 190,
      currentTraffic: 900,
    });
  });

  it('ignores clock entries for a different node', () => {
    setProfileSimulationClock({
      nodeId: 'net-other',
      currentMinuteIndex: 999,
    });
    const { result } = renderHook(() => useProfileSimulationClock(false, selectedNode));
    expect(result.current.currentMinuteIndex).toBe(70);
  });
});
