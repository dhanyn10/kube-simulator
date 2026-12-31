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
});
