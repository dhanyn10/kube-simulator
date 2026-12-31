import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useTrafficWeightModal } from '@/features/config/useTrafficWeightModal';
import { MockBackendGateway, resetBackendGateway, setBackendGateway } from '@/gateway';
import { useFlowStore } from '@/store/useFlowStore';
import { WEB_MIXED_PROFILE } from '@/features/config/trafficWeightProfilePresets';

describe('useTrafficWeightModal', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    useFlowStore.setState({ isSimulating: false });
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('skips loading while closed and guards actions during simulation', async () => {
    const getSpy = vi.spyOn(gateway, 'getTrafficWeightProfiles');
    const performUpdate = vi.fn();
    const closed = renderHook(() =>
      useTrafficWeightModal(false, { id: 'int-1', data: {} }, performUpdate)
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(getSpy).not.toHaveBeenCalled();
    closed.unmount();

    useFlowStore.setState({ isSimulating: true });
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, { id: 'int-1', data: {} }, performUpdate)
    );
    await waitFor(() => expect(getSpy).toHaveBeenCalled());

    act(() => {
      result.current.handleApplyProfile(WEB_MIXED_PROFILE.name);
      result.current.handleClearProfile();
      result.current.handleCreateCustom();
      result.current.handleEditProfile(WEB_MIXED_PROFILE.name);
    });
    await act(async () => {
      await result.current.handleDeleteProfile(WEB_MIXED_PROFILE.name);
    });

    expect(performUpdate).not.toHaveBeenCalled();
    expect(result.current.draft).toBeNull();
  });

  it('renames preset drafts, ignores unknown profiles, and clears an active deleted profile', async () => {
    const activeProfile = {
      name: 'Delete Active',
      entries: [{ id: 'del-1', label: 'Read', probability: 1, weight: 2 }],
    };
    gateway.trafficWeightProfiles.set(activeProfile.name, activeProfile);
    const performUpdate = vi.fn();
    const selectedNode = {
      id: 'int-1',
      data: {
        label: 'Internet',
        activeCombinedProfileName: 'Combo',
        trafficWeightProfile: activeProfile,
      },
    };
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, selectedNode, performUpdate)
    );
    await waitFor(() =>
      expect(result.current.profiles.some((profile) => profile.name === activeProfile.name)).toBe(true)
    );

    act(() => {
      result.current.handleEditProfile('Missing Profile');
    });
    expect(result.current.draft).toBeNull();

    act(() => {
      result.current.handleEditProfile(WEB_MIXED_PROFILE.name);
    });
    expect(result.current.draft?.name).toBe(`${WEB_MIXED_PROFILE.name} Custom`);

    await act(async () => {
      await result.current.handleDeleteProfile(WEB_MIXED_PROFILE.name);
    });
    expect(gateway.trafficWeightProfiles.has(activeProfile.name)).toBe(true);
    expect(performUpdate).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.handleDeleteProfile(activeProfile.name);
    });
    expect(gateway.trafficWeightProfiles.has(activeProfile.name)).toBe(false);
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: undefined,
      activeCombinedProfileName: undefined,
    });
  });

  it('returns false when saving without a valid draft or with a conflicting name', async () => {
    gateway.trafficWeightProfiles.set('Taken Mix', {
      name: 'Taken Mix',
      entries: [{ id: 'taken-1', label: 'Read', probability: 1, weight: 1 }],
    });
    const performUpdate = vi.fn();
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, { id: 'int-1', data: {} }, performUpdate)
    );
    await waitFor(() =>
      expect(result.current.profiles.some((profile) => profile.name === 'Taken Mix')).toBe(true)
    );

    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(false);
    });

    act(() => {
      result.current.setDraft({ name: '   ', entries: [] });
    });
    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(false);
    });

    act(() => {
      result.current.setDraft({ name: 'Empty Mix', entries: [] });
    });
    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(false);
    });

    act(() => {
      result.current.setDraft({
        name: 'Taken Mix',
        entries: [{ id: 'draft-1', label: 'Read', probability: 1, weight: 1 }],
      });
    });
    expect(result.current.nameError).toContain('Taken Mix');
    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(false);
    });

    expect(performUpdate).not.toHaveBeenCalled();
    expect(gateway.trafficWeightProfiles.has('Taken Mix')).toBe(true);
  });

  it('applies, clears, and ignores unknown profiles when simulation is idle', async () => {
    const performUpdate = vi.fn();
    const selectedNode = {
      id: 'int-1',
      data: { label: 'Internet', activeCombinedProfileName: 'Combo' },
    };
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, selectedNode, performUpdate)
    );
    await waitFor(() =>
      expect(result.current.profiles.some((profile) => profile.name === WEB_MIXED_PROFILE.name)).toBe(true)
    );

    act(() => {
      result.current.handleApplyProfile('Missing Profile');
    });
    expect(performUpdate).not.toHaveBeenCalled();

    act(() => {
      result.current.handleApplyProfile(WEB_MIXED_PROFILE.name);
    });
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: WEB_MIXED_PROFILE,
      activeCombinedProfileName: undefined,
    });

    performUpdate.mockClear();
    act(() => {
      result.current.handleClearProfile();
    });
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: undefined,
      activeCombinedProfileName: undefined,
    });

    act(() => {
      result.current.handleCreateCustom();
    });
    expect(result.current.draft).not.toBeNull();
  });

  it('handles save failures and old-profile cleanup failures on save', async () => {
    const oldProfile = {
      name: 'Old Custom',
      entries: [{ id: 'old-1', label: 'Read', probability: 1, weight: 2 }],
    };
    gateway.trafficWeightProfiles.set(oldProfile.name, oldProfile);
    const performUpdate = vi.fn();
    const saveSpy = vi.spyOn(gateway, 'saveTrafficWeightProfile');
    const deleteSpy = vi.spyOn(gateway, 'deleteTrafficWeightProfile');
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, { id: 'int-1', data: {} }, performUpdate)
    );
    await waitFor(() =>
      expect(result.current.profiles.some((profile) => profile.name === oldProfile.name)).toBe(true)
    );

    act(() => {
      result.current.setDraft({
        name: 'Save Failure',
        entries: [{ id: 'draft-1', label: 'Read', probability: 1, weight: 1 }],
      });
    });
    saveSpy.mockResolvedValueOnce(false);
    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(false);
    });
    expect(result.current.saveError).toContain('Failed to save weight profile');
    expect(performUpdate).not.toHaveBeenCalled();

    act(() => {
      result.current.handleEditProfile(oldProfile.name);
    });
    act(() => {
      result.current.setDraft({ ...result.current.draft!, name: 'Renamed Custom' });
    });
    deleteSpy.mockResolvedValueOnce(false);
    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(true);
    });
    expect(gateway.trafficWeightProfiles.has('Renamed Custom')).toBe(true);
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: expect.objectContaining({ name: 'Renamed Custom' }),
    });
    expect(result.current.saveError).toContain('the previous profile could not be removed');
    expect(result.current.draft).toBeNull();
    expect(result.current.isSaving).toBe(false);
  });

  it('reports delete failures for non-preset profiles', async () => {
    const performUpdate = vi.fn();
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, { id: 'int-1', data: {} }, performUpdate)
    );
    await waitFor(() => expect(result.current.profiles.length).toBeGreaterThan(0));

    vi.spyOn(gateway, 'deleteTrafficWeightProfile').mockResolvedValueOnce(false);
    await act(async () => {
      await result.current.handleDeleteProfile('Missing Custom');
    });
    expect(result.current.saveError).toContain('Failed to delete weight profile "Missing Custom"');
    expect(performUpdate).not.toHaveBeenCalled();
  });

  it('saves a new profile without deleting a previous one and deletes inactive profiles quietly', async () => {
    const inactiveProfile = {
      name: 'Inactive Custom',
      entries: [{ id: 'inactive-1', label: 'Read', probability: 1, weight: 1 }],
    };
    gateway.trafficWeightProfiles.set(inactiveProfile.name, inactiveProfile);
    const performUpdate = vi.fn();
    const { result } = renderHook(() =>
      useTrafficWeightModal(true, { id: 'int-1', data: {} }, performUpdate)
    );
    await waitFor(() =>
      expect(result.current.profiles.some((profile) => profile.name === inactiveProfile.name)).toBe(true)
    );

    const deleteSpy = vi.spyOn(gateway, 'deleteTrafficWeightProfile');
    act(() => {
      result.current.setDraft({
        name: 'Fresh Custom',
        entries: [{ id: 'fresh-1', label: 'Write', probability: 0.5, weight: 2 }],
      });
    });
    await act(async () => {
      expect(await result.current.handleSaveDraft()).toBe(true);
    });
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(result.current.saveError).toBe('');
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: expect.objectContaining({ name: 'Fresh Custom' }),
    });

    performUpdate.mockClear();
    await act(async () => {
      await result.current.handleDeleteProfile(inactiveProfile.name);
    });
    expect(gateway.trafficWeightProfiles.has(inactiveProfile.name)).toBe(false);
    expect(performUpdate).not.toHaveBeenCalled();
  });
});
