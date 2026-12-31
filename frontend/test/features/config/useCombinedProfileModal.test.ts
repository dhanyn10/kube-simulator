import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useCombinedProfileModal } from '@/features/config/useCombinedProfileModal';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';
import { useFlowStore } from '@/store/useFlowStore';
import { ECOMMERCE_PROFILE } from '@/features/config/internetProfileGenerators';
import {
  TRAFFIC_WEIGHT_PRESETS,
  UPLOAD_HEAVY_PROFILE,
} from '@/features/config/trafficWeightProfilePresets';
import type { CombinedProfile } from '@/types';

const makeCombined = (name: string): CombinedProfile => ({
  name,
  trafficProfile: {
    name: ECOMMERCE_PROFILE.name,
    hourly: { ...ECOMMERCE_PROFILE.hourly },
  },
  weightProfile: UPLOAD_HEAVY_PROFILE,
});

describe('useCombinedProfileModal', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    useFlowStore.setState({ isSimulating: false });
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('handles closed state, saved traffic dedupe, missing selections, save guards, and edit reset', async () => {
    gateway.internetProfiles.set(ECOMMERCE_PROFILE.name, ECOMMERCE_PROFILE);
    gateway.internetProfiles.set('Saved Traffic', {
      name: 'Saved Traffic',
      hourly: { '00:00': 500 },
    });
    const performUpdate = vi.fn();
    const { result, rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) =>
        useCombinedProfileModal(isOpen, { id: 'int-1', data: { label: 'Internet' } }, performUpdate),
      { initialProps: { isOpen: false } }
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.trafficOptions).toHaveLength(1);

    rerender({ isOpen: true });
    await waitFor(() =>
      expect(result.current.trafficOptions.some((option) => option.value === 'Saved Traffic')).toBe(true)
    );
    expect(
      result.current.trafficOptions.filter((option) => option.value === ECOMMERCE_PROFILE.name)
    ).toHaveLength(1);

    act(() => {
      result.current.setSelectedTrafficName('Missing Traffic');
    });
    expect(result.current.selectedTraffic).toBeNull();
    expect(result.current.peakTraffic).toBe(0);

    act(() => {
      result.current.setFormName('   ');
    });
    await act(async () => {
      expect(await result.current.handleSaveAndApply()).toBe(false);
    });

    act(() => {
      result.current.setFormName('Valid Combined');
    });
    await act(async () => {
      expect(await result.current.handleSaveAndApply()).toBe(false);
    });

    act(() => {
      result.current.setFormName('Custom Name');
      result.current.setSelectedWeightName(UPLOAD_HEAVY_PROFILE.name);
      result.current.handleCancelEdit();
    });
    expect(result.current.formName).toMatch(/^combine-/);
    expect(result.current.selectedTrafficName).toBe(ECOMMERCE_PROFILE.name);
    expect(result.current.selectedWeightName).toBe(TRAFFIC_WEIGHT_PRESETS[0].name);

    act(() => {
      result.current.handleEditCombined('Unknown Combo');
    });
    expect(result.current.editingSourceName).toBeNull();
  });

  it('guards apply, edit, save, and delete while simulation is running', async () => {
    gateway.combinedProfiles.set('Sim Combo', makeCombined('Sim Combo'));
    useFlowStore.setState({ isSimulating: true });
    const performUpdate = vi.fn();
    const { result } = renderHook(() =>
      useCombinedProfileModal(true, { id: 'int-1', data: { label: 'Internet' } }, performUpdate)
    );
    await waitFor(() => expect(result.current.combinedProfiles).toHaveLength(1));

    act(() => {
      result.current.handleApplyCombined('Sim Combo');
      result.current.handleEditCombined('Sim Combo');
    });
    let saveResult = true;
    await act(async () => {
      saveResult = await result.current.handleSaveAndApply();
    });
    await act(async () => {
      await result.current.handleDeleteCombined('Sim Combo');
    });

    expect(saveResult).toBe(false);
    expect(performUpdate).not.toHaveBeenCalled();
    expect(result.current.editingSourceName).toBeNull();
    expect(gateway.combinedProfiles.has('Sim Combo')).toBe(true);
  });

  it('resets edit state after deleting the profile being edited and clears its active marker', async () => {
    gateway.combinedProfiles.set('Edit Delete', makeCombined('Edit Delete'));
    const performUpdate = vi.fn();
    const selectedNode = {
      id: 'int-1',
      data: { label: 'Internet', activeCombinedProfileName: 'Edit Delete' },
    };
    const { result } = renderHook(() =>
      useCombinedProfileModal(true, selectedNode, performUpdate)
    );
    await waitFor(() => expect(result.current.combinedProfiles).toHaveLength(1));

    act(() => {
      result.current.handleEditCombined('Edit Delete');
    });
    expect(result.current.editingSourceName).toBe('Edit Delete');
    expect(
      result.current.trafficOptions.some((option) => option.label.includes('(snapshot)'))
    ).toBe(true);

    await act(async () => {
      await result.current.handleDeleteCombined('Edit Delete');
    });
    await waitFor(() => expect(result.current.combinedProfiles).toHaveLength(0));
    expect(result.current.editingSourceName).toBeNull();
    expect(result.current.formName).toMatch(/^combine-/);
    expect(
      result.current.trafficOptions.some((option) => option.label.includes('(snapshot)'))
    ).toBe(false);
    expect(performUpdate).toHaveBeenCalledWith({ activeCombinedProfileName: undefined });
  });

  it('handles absent node data, malformed traffic profiles, and missing weight selection', async () => {
    const noHourlyTraffic = { name: 'No Hourly', hourly: { '00:00': 100 } };
    const malformedTraffic = {
      name: 'Malformed',
      hourly: { '00:00': 'bad', '01:00': 250 },
    };
    gateway.internetProfiles.set(noHourlyTraffic.name, noHourlyTraffic as any);
    gateway.internetProfiles.set(malformedTraffic.name, malformedTraffic as any);

    const { result } = renderHook(() =>
      useCombinedProfileModal(true, null, vi.fn())
    );
    await waitFor(() =>
      expect(result.current.trafficOptions.some((option) => option.value === 'No Hourly')).toBe(true)
    );

    delete (noHourlyTraffic as any).hourly;
    act(() => {
      result.current.setSelectedTrafficName('No Hourly');
    });
    expect(result.current.peakTraffic).toBe(0);

    act(() => {
      result.current.setSelectedTrafficName('Malformed');
    });
    expect(result.current.peakTraffic).toBe(250);

    act(() => {
      result.current.setSelectedWeightName('Missing Weight');
    });
    expect(result.current.selectedWeight).toBeNull();
  });

  it('falls back to the default weight preset name when merged weights are empty', async () => {
    const originalIterator = TRAFFIC_WEIGHT_PRESETS[Symbol.iterator];
    const { result, rerender } = renderHook(
      ({ isOpen }: { isOpen: boolean }) =>
        useCombinedProfileModal(isOpen, { id: 'int-1', data: {} }, vi.fn()),
      { initialProps: { isOpen: false } }
    );

    try {
      (TRAFFIC_WEIGHT_PRESETS as any)[Symbol.iterator] = function* () {};
      rerender({ isOpen: true });
      await waitFor(() => expect(result.current.weightOptions).toHaveLength(0));
    } finally {
      (TRAFFIC_WEIGHT_PRESETS as any)[Symbol.iterator] = originalIterator;
    }

    expect(result.current.selectedWeightName).toBe(TRAFFIC_WEIGHT_PRESETS[0].name);
  });

  it('applies rich snapshots, preserves preProfileTraffic, and ignores unknown combined names', async () => {
    gateway.combinedProfiles.set('Rich Combo', {
      name: 'Rich Combo',
      trafficProfile: {
        name: 'Legacy Traffic',
        hourly: { '00:00': 0, '01:00': 120 },
        daily: { '00:00': 50 },
        timestamp: 42,
      },
      weightProfile: UPLOAD_HEAVY_PROFILE,
    } as any);
    const performUpdate = vi.fn();
    const selectedNode = {
      id: 'int-1',
      data: {
        label: 'Internet',
        connectionProfile: { name: 'Existing' },
        activeProfileName: 'Existing',
        preProfileTraffic: 321,
        activeCombinedProfileName: 'Rich Combo',
      },
    };
    const { result } = renderHook(() =>
      useCombinedProfileModal(true, selectedNode, performUpdate)
    );
    await waitFor(() => expect(result.current.combinedProfiles).toHaveLength(1));

    act(() => {
      result.current.handleApplyCombined('Unknown Combo');
    });
    expect(performUpdate).not.toHaveBeenCalled();

    act(() => {
      result.current.handleApplyCombined('Rich Combo');
    });
    expect(performUpdate).toHaveBeenCalledWith({
      connectionProfile: {
        name: 'Legacy Traffic',
        hourly: { '00:00': 0, '01:00': 120 },
        daily: { '00:00': 50 },
        timestamp: 42,
      },
      activeProfileName: 'Legacy Traffic',
      trafficWeightProfile: expect.objectContaining({ name: UPLOAD_HEAVY_PROFILE.name }),
      activeCombinedProfileName: 'Rich Combo',
      preProfileTraffic: 321,
      traffic: 1000,
    });
  });

  it('reports a cleanup failure after saving a renamed combined profile', async () => {
    gateway.combinedProfiles.set('Old Combo', makeCombined('Old Combo'));
    vi.spyOn(gateway, 'deleteCombinedProfile').mockResolvedValueOnce(false);
    const performUpdate = vi.fn();
    const { result } = renderHook(() =>
      useCombinedProfileModal(true, { id: 'int-1', data: {} }, performUpdate)
    );
    await waitFor(() => expect(result.current.combinedProfiles).toHaveLength(1));

    act(() => {
      result.current.handleEditCombined('Old Combo');
      result.current.setFormName('Renamed Combo');
    });
    let saved = false;
    await act(async () => {
      saved = await result.current.handleSaveAndApply();
    });

    expect(saved).toBe(true);
    expect(result.current.error).toContain('previous profile could not be removed');
    expect(performUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ activeCombinedProfileName: 'Renamed Combo' })
    );
  });

  it('deletes a non-active combined profile without clearing the active marker', async () => {
    gateway.combinedProfiles.set('Other Combo', makeCombined('Other Combo'));
    const performUpdate = vi.fn();
    const { result } = renderHook(() =>
      useCombinedProfileModal(
        true,
        { id: 'int-1', data: { activeCombinedProfileName: 'Active Combo' } },
        performUpdate
      )
    );
    await waitFor(() => expect(result.current.combinedProfiles).toHaveLength(1));

    await act(async () => {
      await result.current.handleDeleteCombined('Other Combo');
    });

    expect(performUpdate).not.toHaveBeenCalled();
    expect(gateway.combinedProfiles.has('Other Combo')).toBe(false);
  });
});
