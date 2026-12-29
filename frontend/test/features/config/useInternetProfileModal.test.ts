import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';
import {
  useInternetProfileModal,
  generateCustomProfileKey,
  generateRandomHourlyValues,
  ECOMMERCE_PROFILE,
  InternetProfileItem
} from '@/features/config/useInternetProfileModal';
import { HOURS_OF_DAY } from '@/features/ui';
import { useFlowStore } from '@/store';

const mockGetInternetProfiles = vi.fn();
const mockSaveInternetProfile = vi.fn();
const mockDeleteInternetProfile = vi.fn();

// Mock window.go
beforeEach(() => {
  (window as any).go = {
    main: {
      App: {
        GetInternetProfiles: mockGetInternetProfiles,
        SaveInternetProfile: mockSaveInternetProfile,
        DeleteInternetProfile: mockDeleteInternetProfile
      }
    }
  };
});

describe('useInternetProfileModal', () => {
  const mockPerformUpdate = vi.fn();
  const mockOnClose = vi.fn();

  const dummyNode = {
    id: 'node-internet-1',
    data: {
      label: 'Internet Connection',
      activeProfileName: ECOMMERCE_PROFILE.name,
      connectionProfile: ECOMMERCE_PROFILE
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetInternetProfiles.mockResolvedValue([]);
    mockSaveInternetProfile.mockResolvedValue(true);
    mockDeleteInternetProfile.mockResolvedValue(true);
  });

  it('generateCustomProfileKey generates timestamped custom key string', () => {
    const key = generateCustomProfileKey();
    expect(key).toMatch(/^custom-\d{14}$/);
  });

  it('generateRandomHourlyValues generates random values for all 24 hours of the day', () => {
    const randoms = generateRandomHourlyValues();
    HOURS_OF_DAY.forEach((hour) => {
      expect(randoms[hour]).toBeGreaterThanOrEqual(500);
      expect(randoms[hour]).toBeLessThanOrEqual(5000);
      expect(randoms[hour] % 50).toBe(0);
    });
  });

  it('initializes default state correctly and handles isOpen false', () => {
    const { result, rerender } = renderHook(
      ({ isOpen }) => useInternetProfileModal(isOpen, dummyNode, mockPerformUpdate, mockOnClose),
      { initialProps: { isOpen: false } }
    );

    expect(result.current.viewMode).toBe('grid');
    expect(result.current.activeProfileName).toBe(ECOMMERCE_PROFILE.name);

    // Rerender with isOpen = true to trigger effect
    rerender({ isOpen: true });
    expect(result.current.viewMode).toBe('grid');
  });

  it('fetches and normalizes saved custom profiles from Wails backend including legacy daily profiles', async () => {
    const custom1: InternetProfileItem = {
      name: 'Custom 1',
      hourly: HOURS_OF_DAY.reduce((acc, h) => ({ ...acc, [h]: 1200 }), {})
    };

    const legacyProfile = {
      name: 'Legacy Daily Profile',
      daily: { Mon: 800, Tue: 900 }
    };

    mockGetInternetProfiles.mockResolvedValue([custom1, legacyProfile]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    await act(async () => {
      // Trigger effect
    });

    expect(result.current.profiles).toHaveLength(3);
    expect(result.current.profiles.find((p) => p.name === 'Custom 1')).toBeDefined();
    const normalizedLegacy = result.current.profiles.find((p) => p.name === 'Legacy Daily Profile');
    expect(normalizedLegacy).toBeDefined();
    expect(normalizedLegacy?.hourly['00:00']).toBe(800);
  });

  it('handles backend error during fetchProfiles gracefully', async () => {
    mockGetInternetProfiles.mockRejectedValue(new Error('Backend error'));

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    await act(async () => {});

    expect(result.current.profiles).toEqual([ECOMMERCE_PROFILE]);
  });

  it('does not refetch profiles when selectedNode updates while modal remains open', async () => {
    const { rerender } = renderHook(
      ({ node }) => useInternetProfileModal(true, node, mockPerformUpdate, mockOnClose),
      { initialProps: { node: dummyNode } }
    );

    await act(async () => {});
    expect(mockGetInternetProfiles).toHaveBeenCalledTimes(1);
    mockGetInternetProfiles.mockClear();

    rerender({
      node: {
        ...dummyNode,
        data: { ...dummyNode.data, currentMinuteIndex: 60 }
      }
    });
    await act(async () => {});

    expect(mockGetInternetProfiles).not.toHaveBeenCalled();
  });

  it('handles apply profile when profileObj is provided, omitted, or missing hourly 00:00', () => {
    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    const customProfile: InternetProfileItem = {
      name: 'Direct Custom',
      hourly: {}
    };

    // Apply with profileObj directly provided (hourly 00:00 is missing, falls back to 1000)
    act(() => {
      result.current.handleApplyProfile('Direct Custom', customProfile);
    });

    expect(mockPerformUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        activeProfileName: 'Direct Custom',
        traffic: 1000
      })
    );

    // Apply by profileName finding in profiles list (fallback to ECOMMERCE_PROFILE if not found)
    act(() => {
      result.current.handleApplyProfile('NonExistentProfile');
    });

    expect(mockPerformUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        activeProfileName: ECOMMERCE_PROFILE.name
      })
    );
  });

  it('restores the exact manual traffic value when the active profile is deselected', () => {
    const inactiveNode = {
      id: 'node-internet-1',
      data: {
        label: 'Internet Connection',
        traffic: 5000,
        activeProfileName: '',
        connectionProfile: undefined
      }
    };

    const { result, rerender } = renderHook(
      ({ node }) => useInternetProfileModal(true, node, mockPerformUpdate, mockOnClose),
      { initialProps: { node: inactiveNode } }
    );

    act(() => {
      result.current.handleApplyProfile(ECOMMERCE_PROFILE.name);
    });

    expect(mockPerformUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        activeProfileName: ECOMMERCE_PROFILE.name,
        preProfileTraffic: 5000
      })
    );

    // performUpdate writes to the store in production, and the parent passes the
    // refreshed node back down. Simulate that before clicking the active profile again.
    const appliedNode = {
      ...inactiveNode,
      data: {
        ...inactiveNode.data,
        activeProfileName: ECOMMERCE_PROFILE.name,
        connectionProfile: ECOMMERCE_PROFILE,
        traffic: ECOMMERCE_PROFILE.hourly['00:00'],
        preProfileTraffic: 5000
      }
    };
    rerender({ node: appliedNode });

    act(() => {
      result.current.handleApplyProfile(ECOMMERCE_PROFILE.name);
    });

    expect(mockPerformUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        activeProfileName: '',
        connectionProfile: undefined,
        preProfileTraffic: undefined,
        traffic: 5000
      })
    );
  });

  it('keeps the original manual traffic when switching between two profiles', () => {
    const nodeWithProfile = {
      ...dummyNode,
      data: { ...dummyNode.data, traffic: 4200, preProfileTraffic: 4200 }
    };
    const { result } = renderHook(() =>
      useInternetProfileModal(true, nodeWithProfile, mockPerformUpdate, mockOnClose)
    );

    act(() => {
      result.current.handleApplyProfile('Another Profile', {
        name: 'Another Profile',
        hourly: { '00:00': 900 }
      });
    });

    expect(mockPerformUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ preProfileTraffic: 4200, traffic: 900 })
    );
  });

  it('clears activeCombinedProfileName when applying a profile to a combined node', () => {
    const combinedNode = {
      ...dummyNode,
      data: { ...dummyNode.data, activeCombinedProfileName: 'combo-1' }
    };
    const { result } = renderHook(() =>
      useInternetProfileModal(true, combinedNode, mockPerformUpdate, mockOnClose)
    );

    act(() => {
      result.current.handleApplyProfile('Another Profile', {
        name: 'Another Profile',
        hourly: { '00:00': 900 }
      });
    });

    expect(mockPerformUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ activeCombinedProfileName: undefined })
    );
  });

  it('handles opening details, updating detail point (already custom vs non-custom), updating detail name, and saving detail profile', async () => {
    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    act(() => {
      result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
    });

    expect(result.current.viewMode).toBe('details');

    // Open details for non-existent profile name falls back to ECOMMERCE_PROFILE
    act(() => {
      result.current.handleOpenDetails('UnknownProfileName');
    });
    expect(result.current.detailProfile.name).toBe(ECOMMERCE_PROFILE.name);

    // Update detail name directly
    act(() => {
      result.current.handleUpdateDetailName('Updated Detail Name');
    });
    expect(result.current.detailProfile.name).toBe('Updated Detail Name');

    // Update point on an explicitly renamed profile keeps the chosen name
    act(() => {
      result.current.handleUpdateDetailPoint('00:00', 2500);
    });

    expect(result.current.detailProfile.hourly['00:00']).toBe(2500);
    expect(result.current.detailProfile.name).toBe('Updated Detail Name');

    // Update point again keeps the same name
    act(() => {
      result.current.handleUpdateDetailPoint('01:00', 3000);
    });
    expect(result.current.detailProfile.hourly['01:00']).toBe(3000);

    // Rename to another custom name and update point again
    act(() => {
      result.current.handleUpdateDetailName('Renamed Non Custom');
    });
    act(() => {
      result.current.handleUpdateDetailPoint('02:00', 3500);
    });
    expect(result.current.detailProfile.name).toBe('Renamed Non Custom');
    expect(result.current.detailProfile.hourly['02:00']).toBe(3500);

    // Save empty detail name (no-op)
    act(() => {
      result.current.handleUpdateDetailName('   ');
    });
    await act(async () => {
      await result.current.handleSaveAndApplyDetailProfile();
    });
    expect(mockSaveInternetProfile).not.toHaveBeenCalled();

    // Save valid detail name
    act(() => {
      result.current.handleUpdateDetailName('Valid Custom Detail');
    });
    await act(async () => {
      await result.current.handleSaveAndApplyDetailProfile();
    });
    expect(mockSaveInternetProfile).toHaveBeenCalledWith('Valid Custom Detail', expect.any(String));
  });

  it('edits points of a saved custom profile in place without renaming or forking', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'My Saved Profile', hourly: { '00:00': 1000 } }
    ]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});

    act(() => {
      result.current.handleOpenDetails('My Saved Profile');
    });
    act(() => {
      result.current.handleUpdateDetailPoint('00:00', 2500);
    });

    expect(result.current.detailProfile.name).toBe('My Saved Profile');
    expect(result.current.detailProfile.hourly['00:00']).toBe(2500);

    await act(async () => {
      await result.current.handleSaveAndApplyDetailProfile();
    });

    expect(mockSaveInternetProfile).toHaveBeenCalledWith('My Saved Profile', expect.any(String));
    expect(mockDeleteInternetProfile).not.toHaveBeenCalled();
  });

  it('clones the built-in default profile when editing its points', async () => {
    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});

    act(() => {
      result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
    });
    act(() => {
      result.current.handleUpdateDetailPoint('00:00', 2500);
    });

    expect(result.current.detailProfile.name).toMatch(/^custom-\d{14}$/);
    expect(result.current.detailProfile.hourly['00:00']).toBe(2500);
  });

  it('updates detail point when profile name starts with custom- without changing profile name', async () => {
    const customProfile: InternetProfileItem = {
      name: 'custom-12345678901234',
      hourly: { '00:00': 1000 }
    };
    mockGetInternetProfiles.mockResolvedValue([customProfile]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    await act(async () => {});

    act(() => {
      result.current.handleOpenDetails('custom-12345678901234');
    });

    expect(result.current.detailProfile.name).toBe('custom-12345678901234');

    act(() => {
      result.current.handleUpdateDetailPoint('00:00', 2000);
    });

    expect(result.current.detailProfile.hourly['00:00']).toBe(2000);
    expect(result.current.detailProfile.name).toBe('custom-12345678901234');
  });

  it('deletes the previous saved profile when renaming through Save & Apply', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Old Saved Profile', hourly: { '00:00': 1200 } }
    ]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});

    act(() => {
      result.current.handleOpenDetails('Old Saved Profile');
    });
    act(() => {
      result.current.handleUpdateDetailName('New Saved Profile');
    });

    await act(async () => {
      await result.current.handleSaveAndApplyDetailProfile();
    });

    expect(mockSaveInternetProfile).toHaveBeenCalledWith('New Saved Profile', expect.any(String));
    expect(mockDeleteInternetProfile).toHaveBeenCalledWith('Old Saved Profile');
  });

  it('deletes the previous saved profile when renaming through manual auto-save', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Old Auto Profile', hourly: { '00:00': 1500 } }
    ]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});

    act(() => {
      result.current.handleOpenDetails('Old Auto Profile');
    });
    act(() => {
      result.current.handleUpdateDetailName('New Auto Profile');
    });
    await act(async () => {
      result.current.handleManualAutoSave();
    });

    expect(mockSaveInternetProfile).toHaveBeenCalledWith('New Auto Profile', expect.any(String));
    expect(mockDeleteInternetProfile).toHaveBeenCalledWith('Old Auto Profile');
  });

  it('blocks renaming to an existing profile name and exposes an error', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Existing Profile', hourly: { '00:00': 900 } }
    ]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});

    act(() => {
      result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
    });
    act(() => {
      result.current.handleUpdateDetailName('Existing Profile');
    });

    expect(result.current.detailNameError).toContain('Existing Profile');
    await act(async () => {
      result.current.handleManualAutoSave();
      await result.current.handleSaveAndApplyDetailProfile();
    });
    expect(mockSaveInternetProfile).not.toHaveBeenCalled();
    expect(mockDeleteInternetProfile).not.toHaveBeenCalled();
  });

  it('blocks creating a custom profile with an existing name', async () => {
    mockGetInternetProfiles.mockResolvedValue([
      { name: 'Existing Profile', hourly: { '00:00': 900 } }
    ]);

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});

    act(() => {
      result.current.handleStartCustomProfile();
    });
    act(() => {
      result.current.setNewProfileName('Existing Profile');
    });

    expect(result.current.customNameError).toContain('Existing Profile');
    await act(async () => {
      await result.current.handleSaveCustomProfile();
    });
    expect(mockSaveInternetProfile).not.toHaveBeenCalled();
  });

  it('keeps the detail view open and reports an error when Save & Apply fails', async () => {
    mockSaveInternetProfile.mockRejectedValue(new Error('Save failed'));

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    act(() => {
      result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
    });

    await act(async () => {
      await result.current.handleSaveAndApplyDetailProfile();
    });

    expect(result.current.viewMode).toBe('details');
    expect(result.current.autoSaveStatus).toBe('error');
    expect(mockPerformUpdate).not.toHaveBeenCalled();
  });

  it('covers handleSetDetailProfileObj setter action', () => {
    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    const newObj: InternetProfileItem = {
      name: 'Set Profile Obj',
      hourly: { '00:00': 1500 }
    };

    act(() => {
      result.current.handleSetDetailProfileObj(newObj);
    });

    expect(result.current.detailProfile).toEqual(newObj);
  });

  it('handles custom profile workflow with graph randomization and saving empty/valid profile names', async () => {
    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    act(() => {
      result.current.handleStartCustomProfile();
    });

    expect(result.current.viewMode).toBe('custom');
    expect(result.current.newProfileName).toMatch(/^custom-\d{14}$/);

    act(() => {
      result.current.handleRandomizeCustomValues();
    });

    expect(result.current.customHourlyValues).toBeDefined();

    act(() => {
      result.current.handleUpdateCustomPoint('00:00', 4000);
    });

    expect(result.current.customHourlyValues['00:00']).toBe(4000);

    // Save with empty name (no-op)
    act(() => {
      result.current.setNewProfileName('   ');
    });
    await act(async () => {
      await result.current.handleSaveCustomProfile();
    });
    expect(mockSaveInternetProfile).not.toHaveBeenCalled();

    // Save with valid name
    act(() => {
      result.current.setNewProfileName('New Saved Custom');
    });
    await act(async () => {
      await result.current.handleSaveCustomProfile();
    });

    expect(mockSaveInternetProfile).toHaveBeenCalledWith('New Saved Custom', expect.any(String));
    expect(result.current.viewMode).toBe('grid');
    expect(mockPerformUpdate).toHaveBeenCalled();
  });

  it('keeps the custom view open and shows an error when save fails', async () => {
    mockSaveInternetProfile.mockRejectedValue(new Error('Save failed'));

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    act(() => {
      result.current.handleStartCustomProfile();
    });

    await act(async () => {
      await result.current.handleSaveCustomProfile();
    });

    expect(result.current.viewMode).toBe('custom');
    expect(result.current.actionError).toContain('Failed to save profile');
    expect(mockPerformUpdate).not.toHaveBeenCalled();
  });

  it('handles deleting profiles (preventing default, active profile fallback, and detail view reset)', async () => {
    const custom1: InternetProfileItem = {
      name: 'Custom To Delete',
      hourly: {}
    };
    mockGetInternetProfiles.mockResolvedValue([custom1]);

    const activeCustomNode = {
      ...dummyNode,
      data: {
        ...dummyNode.data,
        activeProfileName: 'Custom To Delete'
      }
    };

    const { result } = renderHook(() =>
      useInternetProfileModal(true, activeCustomNode, mockPerformUpdate, mockOnClose)
    );

    await act(async () => {});

    // Try deleting ECOMMERCE_PROFILE (early return no-op)
    await act(async () => {
      await result.current.handleDeleteProfile(ECOMMERCE_PROFILE.name);
    });
    expect(mockDeleteInternetProfile).not.toHaveBeenCalled();

    // Open detail for 'Custom To Delete'
    act(() => {
      result.current.handleOpenDetails('Custom To Delete');
    });
    expect(result.current.viewMode).toBe('details');

    // Delete active custom profile
    await act(async () => {
      await result.current.handleDeleteProfile('Custom To Delete');
    });

    expect(mockDeleteInternetProfile).toHaveBeenCalledWith('Custom To Delete');
    expect(mockPerformUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        activeProfileName: ECOMMERCE_PROFILE.name
      })
    );
    expect(result.current.viewMode).toBe('grid');
  });

  it('keeps state intact and reports an error when delete fails', async () => {
    mockDeleteInternetProfile.mockRejectedValue(new Error('Delete failed'));

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );
    await act(async () => {});
    mockGetInternetProfiles.mockClear();

    await act(async () => {
      await result.current.handleDeleteProfile('Some Custom');
    });

    expect(result.current.actionError).toContain('Failed to delete profile');
    expect(mockGetInternetProfiles).not.toHaveBeenCalled();
    expect(mockPerformUpdate).not.toHaveBeenCalled();
  });

  it('handles deleting active profile when detailProfile name differs, updating detail point for custom- prefixed profile, and legacy profile without daily property', async () => {
    const customToDelete: InternetProfileItem = {
      name: 'Custom 2',
      hourly: {}
    };
    const emptyLegacyProfile = {
      name: 'Legacy No Daily'
    };
    mockGetInternetProfiles.mockResolvedValue([customToDelete, emptyLegacyProfile]);

    const activeCustomNode = {
      ...dummyNode,
      data: {
        ...dummyNode.data,
        activeProfileName: 'Custom 2'
      }
    };

    const { result } = renderHook(() =>
      useInternetProfileModal(true, activeCustomNode, mockPerformUpdate, mockOnClose)
    );

    await act(async () => {});

    // Verify normalization for empty legacy profile fallback to 1000
    const legacyNoDaily = result.current.profiles.find((p) => p.name === 'Legacy No Daily');
    expect(legacyNoDaily?.hourly['00:00']).toBe(1000);

    // Open detail for ECOMMERCE_PROFILE so detailProfile.name !== 'Custom 2'
    act(() => {
      result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
    });
    expect(result.current.detailProfile.name).toBe(ECOMMERCE_PROFILE.name);

    // Update detail point for custom- named profile without changing name
    act(() => {
      result.current.handleUpdateDetailName('custom-12345678901234');
    });
    act(() => {
      result.current.handleUpdateDetailPoint('02:00', 1800);
    });
    expect(result.current.detailProfile.name).toBe('custom-12345678901234');

    // Delete 'Custom 2' while activeProfileName === 'Custom 2' but detailProfile.name === 'custom-12345678901234'
    await act(async () => {
      await result.current.handleDeleteProfile('Custom 2');
    });

    expect(mockDeleteInternetProfile).toHaveBeenCalledWith('Custom 2');
    expect(mockPerformUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        activeProfileName: ECOMMERCE_PROFILE.name
      })
    );
    // viewMode should remain 'details' because detailProfile.name was not 'Custom 2'
    expect(result.current.viewMode).toBe('details');
  });

  it('handles missing window.go and optional chaining fallbacks when window.go is undefined', async () => {
    delete (window as any).go;

    const { result } = renderHook(() =>
      useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
    );

    await act(async () => {});

    expect(result.current.profiles).toEqual([ECOMMERCE_PROFILE]);

    act(() => {
      result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      result.current.handleUpdateDetailName('Test Detail Without Go');
    });

    await act(async () => {
      await result.current.handleSaveAndApplyDetailProfile();
    });

    act(() => {
      result.current.handleStartCustomProfile();
      result.current.setNewProfileName('Test Custom Without Go');
    });

    await act(async () => {
      await result.current.handleSaveCustomProfile();
    });

    await act(async () => {
      await result.current.handleDeleteProfile('Test Custom Without Go');
    });
  });

  describe('Auto Save functionality', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('triggers debounced auto-save after 3 seconds upon detail profile modification', async () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });

      expect(result.current.autoSaveStatus).toBe('idle');

      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 3300);
      });

      expect(mockSaveInternetProfile).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });

      expect(mockSaveInternetProfile).toHaveBeenCalled();
      expect(result.current.autoSaveStatus).toBe('saved');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      expect(result.current.autoSaveStatus).toBe('idle');
    });

    it('keeps auto-save debounce timer when selectedNode and performUpdate change during simulation ticks', async () => {
      const firstPerformUpdate = vi.fn();
      const { result, rerender } = renderHook(
        ({ node, performUpdate }) => useInternetProfileModal(true, node, performUpdate, mockOnClose),
        { initialProps: { node: dummyNode, performUpdate: firstPerformUpdate } }
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });
      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 3300);
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      const latestPerformUpdate = vi.fn();
      rerender({
        node: {
          ...dummyNode,
          data: { ...dummyNode.data, currentMinuteIndex: 60 }
        },
        performUpdate: latestPerformUpdate
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      expect(mockSaveInternetProfile).toHaveBeenCalledTimes(1);
      expect(latestPerformUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionProfile: expect.objectContaining({ name: expect.stringMatching(/^custom-/) }),
          activeProfileName: expect.stringMatching(/^custom-/)
        })
      );
    });

    it('handles manual auto save click immediately and clears pending timer', async () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });

      act(() => {
        result.current.handleUpdateDetailPoint('01:00', 4400);
      });

      await act(async () => {
        result.current.handleManualAutoSave();
      });

      expect(mockSaveInternetProfile).toHaveBeenCalled();

      mockSaveInternetProfile.mockClear();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });

      expect(mockSaveInternetProfile).not.toHaveBeenCalled();
    });

    it('skips auto-save timer when isAutoSaveEnabled is set to false', async () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
        result.current.setIsAutoSaveEnabled(false);
      });

      act(() => {
        result.current.handleUpdateDetailPoint('02:00', 5000);
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });

      expect(mockSaveInternetProfile).not.toHaveBeenCalled();
    });

    it('does nothing in executeAutoSave when detailProfile name is empty string', async () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
        result.current.handleUpdateDetailName('');
      });

      await act(async () => {
        result.current.handleManualAutoSave();
      });

      expect(mockSaveInternetProfile).not.toHaveBeenCalled();
    });

    it('covers legacy daily profile normalization with empty daily object and fetchProfiles returning non-array', async () => {
      // 1. legacy profile with empty daily object
      const legacyEmptyDaily = {
        name: 'Legacy Empty Daily',
        daily: {}
      };
      mockGetInternetProfiles.mockResolvedValue([legacyEmptyDaily]);

      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      await act(async () => {});

      const norm = result.current.profiles.find((p) => p.name === 'Legacy Empty Daily');
      expect(norm?.hourly['00:00']).toBe(1000);

      // 2. fetchProfiles returning non-array
      mockGetInternetProfiles.mockResolvedValue(null as any);
      await act(async () => {
        // Trigger fetchProfiles
      });
    });

    it('covers handleApplyProfile when activeProfileName matches profileName but profileObj is provided', () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      const profileObj: InternetProfileItem = {
        name: ECOMMERCE_PROFILE.name,
        hourly: { '00:00': 3000 }
      };

      act(() => {
        result.current.handleApplyProfile(ECOMMERCE_PROFILE.name, profileObj);
      });

      expect(mockPerformUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          activeProfileName: ECOMMERCE_PROFILE.name,
          traffic: 3000
        })
      );
    });

    it('reports an error without applying or marking saved when auto-save fails, then retries successfully', async () => {
      mockSaveInternetProfile.mockRejectedValueOnce(new Error('Auto save backend error'));

      const nodeWithActive = {
        ...dummyNode,
        data: {
          ...dummyNode.data,
          activeProfileName: ECOMMERCE_PROFILE.name
        }
      };

      const { result } = renderHook(() =>
        useInternetProfileModal(true, nodeWithActive, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });

      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 9999);
      });

      await act(async () => {
        result.current.handleManualAutoSave();
      });

      expect(result.current.autoSaveStatus).toBe('error');
      expect(mockPerformUpdate).not.toHaveBeenCalled();

      await act(async () => {
        result.current.handleManualAutoSave();
      });

      expect(result.current.autoSaveStatus).toBe('saved');
      expect(mockPerformUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          activeProfileName: expect.stringMatching(/^custom-/)
        })
      );
    });

    it('clears pending auto-save timer when viewMode changes away from details', async () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });

      // Modify detail point to start 3s auto-save timer
      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 3300);
      });

      // Switch viewMode to 'grid' while timer is still running
      act(() => {
        result.current.setViewMode('grid');
      });

      // Fast forward time past 3 seconds
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3500);
      });

      // SaveInternetProfile should NOT have been called because timer was cleared
      expect(mockSaveInternetProfile).not.toHaveBeenCalled();
    });

    it('does not reset viewMode when rerendered with isOpen true and changed selectedNode', () => {
      const { result, rerender } = renderHook(
        ({ node }) => useInternetProfileModal(true, node, mockPerformUpdate, mockOnClose),
        { initialProps: { node: dummyNode } }
      );

      act(() => {
        result.current.setViewMode('custom');
      });
      expect(result.current.viewMode).toBe('custom');

      // Re-render with new node reference while isOpen remains true
      act(() => {
        rerender({
          node: {
            ...dummyNode,
            data: { ...dummyNode.data, activeProfileName: 'UpdatedNode' }
          }
        });
      });

      // viewMode should NOT have been reset to 'grid' because prevIsOpenRef.current was true
      expect(result.current.viewMode).toBe('custom');
    });

    it('skips the open-transition reset when the effect reruns in StrictMode', () => {
      const { result } = renderHook(
        () => useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose),
        { wrapper: React.StrictMode }
      );

      act(() => {
        result.current.setViewMode('custom');
      });
      expect(result.current.viewMode).toBe('custom');
    });

    it('clears autoSaveTimerRef and savedStatusTimerRef when modal closes (isOpen becomes false)', async () => {
      const { result, rerender } = renderHook(
        ({ isOpen }) => useInternetProfileModal(isOpen, dummyNode, mockPerformUpdate, mockOnClose),
        { initialProps: { isOpen: true } }
      );

      // 1. Trigger autoSaveTimer by opening details and modifying a point
      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });
      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 3300);
      });

      // Now autoSaveTimerRef.current is active. Close the modal:
      act(() => {
        rerender({ isOpen: false });
      });
      expect(result.current.autoSaveStatus).toBe('idle');

      // 2. Re-open modal and trigger auto-save so savedStatusTimerRef.current is active
      act(() => {
        rerender({ isOpen: true });
      });
      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });
      await act(async () => {
        result.current.handleManualAutoSave();
      });
      expect(result.current.autoSaveStatus).toBe('saved');

      // Now savedStatusTimerRef.current is active. Close the modal:
      act(() => {
        rerender({ isOpen: false });
      });
      expect(result.current.autoSaveStatus).toBe('idle');
    });

    it('covers executeAutoSave clearing previous savedStatusTimerRef on rapid subsequent saves without resetting traffic', async () => {
      const activeNodeNoHourlyZero = {
        ...dummyNode,
        data: {
          ...dummyNode.data,
          activeProfileName: 'ProfileNoHourlyZero',
          traffic: 7777,
          preProfileTraffic: 7777
        }
      };

      const { result } = renderHook(() =>
        useInternetProfileModal(true, activeNodeNoHourlyZero, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleSetDetailProfileObj({
          name: 'ProfileNoHourlyZero',
          hourly: { '01:00': 2000 }
        });
      });

      // First auto-save updates the definition only and sets savedStatusTimerRef.
      await act(async () => {
        result.current.handleManualAutoSave();
      });

      expect(mockPerformUpdate).toHaveBeenCalledWith({
        connectionProfile: expect.objectContaining({ name: 'ProfileNoHourlyZero' }),
        activeProfileName: 'ProfileNoHourlyZero'
      });
      const savedUpdates = mockPerformUpdate.mock.calls.map((call) => call[0] as Record<string, unknown>);
      expect(savedUpdates.every((update) => !Object.prototype.hasOwnProperty.call(update, 'traffic'))).toBe(true);
      expect(result.current.autoSaveStatus).toBe('saved');

      // Second auto-save while savedStatusTimerRef is still running: triggers line 252 clearTimeout
      await act(async () => {
        result.current.handleManualAutoSave();
      });

      expect(result.current.autoSaveStatus).toBe('saved');
    });

    it('handles undefined or null selectedNode fallback to empty object', () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, null, mockPerformUpdate, mockOnClose)
      );
      expect(result.current.activeProfileName).toBe('');
    });

    it('skips scheduling autoSave when detailProfile matches lastSavedDetailJsonRef', async () => {
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      // Open details
      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });

      // Update point and trigger autoSave so lastSavedDetailJsonRef is set
      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 4000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(result.current.autoSaveStatus).toBe('saved');

      // Now toggle isAutoSaveEnabled false then true without modifying detailProfile
      act(() => {
        result.current.setIsAutoSaveEnabled(false);
      });
      act(() => {
        result.current.setIsAutoSaveEnabled(true);
      });
    });

    it('guards profile mutations while the simulation is running', async () => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });
      expect(result.current.viewMode).toBe('grid');

      act(() => {
        result.current.handleStartCustomProfile();
      });
      expect(result.current.viewMode).toBe('grid');

      const initialCustomHourly = result.current.customHourlyValues;
      const initialDetailProfile = result.current.detailProfile;
      act(() => {
        result.current.handleApplyProfile('Some Profile');
        result.current.handleUpdateDetailPoint('00:00', 9999);
        result.current.handleUpdateDetailName('Renamed');
        result.current.handleRandomizeCustomValues();
        result.current.handleUpdateCustomPoint('00:00', 9999);
        result.current.handleSetDetailProfileObj({ name: 'Ignored', hourly: {} });
      });
      expect(mockPerformUpdate).not.toHaveBeenCalled();
      expect(result.current.detailProfile).toBe(initialDetailProfile);
      expect(result.current.detailProfile).toEqual(ECOMMERCE_PROFILE);
      expect(result.current.customHourlyValues).toBe(initialCustomHourly);

      await act(async () => {
        await result.current.handleSaveAndApplyDetailProfile();
        await result.current.handleSaveCustomProfile();
        await result.current.handleDeleteProfile('Custom Profile');
      });
      expect(mockSaveInternetProfile).not.toHaveBeenCalled();
      expect(mockDeleteInternetProfile).not.toHaveBeenCalled();
      useFlowStore.setState({ isSimulating: false, isPaused: false });
    });

    it('defers pending auto-save while simulation runs and resumes after pause/stop', async () => {
      useFlowStore.setState({ isSimulating: false, isPaused: false });
      const { result } = renderHook(() =>
        useInternetProfileModal(true, dummyNode, mockPerformUpdate, mockOnClose)
      );

      act(() => {
        result.current.handleOpenDetails(ECOMMERCE_PROFILE.name);
      });
      act(() => {
        result.current.handleUpdateDetailPoint('00:00', 3600);
      });

      // Simulation starts before the debounce fires: pending auto-save must wait.
      act(() => {
        useFlowStore.setState({ isSimulating: true, isPaused: false });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(mockSaveInternetProfile).not.toHaveBeenCalled();

      // Manual save during running is also deferred.
      await act(async () => {
        result.current.handleManualAutoSave();
      });
      expect(mockSaveInternetProfile).not.toHaveBeenCalled();

      // Pausing resumes the pending auto-save.
      await act(async () => {
        useFlowStore.setState({ isSimulating: false, isPaused: true });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(mockSaveInternetProfile).toHaveBeenCalled();
      useFlowStore.setState({ isSimulating: false, isPaused: false });
    });
  });
});

