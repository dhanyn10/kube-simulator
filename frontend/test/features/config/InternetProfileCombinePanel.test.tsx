import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useFlowStore } from '@/store/useFlowStore';
import { MockBackendGateway, setBackendGateway, resetBackendGateway } from '@/gateway';
import { InternetProfileCombinePanel } from '@/features/config/InternetProfileCombinePanel';
import { ECOMMERCE_PROFILE } from '@/features/config/internetProfileGenerators';
import { UPLOAD_HEAVY_PROFILE } from '@/features/config/trafficWeightProfilePresets';
import { normalizeCombinedProfile } from '@/features/config/combinedProfilePersistence';
import { generateCombinedProfileKey } from '@/features/config/combinedProfileGenerators';
import type { CombinedProfile } from '@/types';

const renderPanel = (selectedNode: any = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } }, performUpdate = vi.fn()) => {
  render(
    <InternetProfileCombinePanel
      isOpen
      selectedNode={selectedNode}
      performUpdate={performUpdate}
    />
  );
  return performUpdate;
};

const makeCombined = (overrides: Partial<CombinedProfile> = {}): CombinedProfile => ({
  name: 'Saved Combo',
  trafficProfile: {
    name: ECOMMERCE_PROFILE.name,
    hourly: { ...ECOMMERCE_PROFILE.hourly },
  },
  weightProfile: UPLOAD_HEAVY_PROFILE,
  ...overrides,
});

describe('InternetProfileCombinePanel', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new MockBackendGateway();
    setBackendGateway(gateway);
    useFlowStore.setState({ colorMode: 'dark', isSimulating: false });
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('renders light-theme header and empty-state styles', async () => {
    useFlowStore.setState({ colorMode: 'light', isSimulating: false });

    await act(async () => {
      renderPanel();
    });

    const header = await screen.findByText('Combine Traffic + Weight');
    expect(header.className).toContain('text-slate-700');
    expect(screen.getByText('Combined Profiles').className).toContain('text-slate-700');
    expect(screen.getByTestId('combined-profile-empty').className).toContain('bg-slate-50');
  });

  it('renders the form, preview and empty gallery', async () => {
    await act(async () => {
      renderPanel();
    });

    expect(await screen.findByText('Combine Traffic + Weight')).toBeDefined();
    const nameInput = screen.getByTestId('combined-profile-name-input') as HTMLInputElement;
    expect(nameInput.value).toMatch(/^combine-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}-\d{2}$/);
    expect(nameInput.value).toBe(generateCombinedProfileKey());
    expect((screen.getByTestId('combined-traffic-select') as HTMLSelectElement).value).toBe(
      ECOMMERCE_PROFILE.name
    );
    expect((screen.getByTestId('combined-weight-select') as HTMLSelectElement).value).toBe('Web Mixed');
    expect(screen.getByTestId('combined-profile-preview').textContent).toContain('Peak traffic');
    expect(screen.getByTestId('combined-profile-empty')).toBeDefined();
  });

  it('formats the default combined profile name from the timestamp and lets users edit it', async () => {
    expect(generateCombinedProfileKey(new Date(2026, 11, 27, 8, 5, 9))).toBe(
      'combine-27-12-2026-08-05-09'
    );

    await act(async () => {
      renderPanel();
    });
    await screen.findByText('Combine Traffic + Weight');

    const nameInput = screen.getByTestId('combined-profile-name-input') as HTMLInputElement;
    const defaultValue = nameInput.value;
    fireEvent.change(nameInput, { target: { value: 'Custom Combined' } });
    expect(nameInput.value).toBe('Custom Combined');
    expect(nameInput.value).not.toBe(defaultValue);
  });

  it('saves and applies a combined profile snapshot', async () => {
    const performUpdate = vi.fn();
    await act(async () => {
      renderPanel(undefined, performUpdate);
    });
    await screen.findByText('Combine Traffic + Weight');

    fireEvent.change(screen.getByTestId('combined-profile-name-input'), {
      target: { value: 'Night Upload' },
    });
    fireEvent.change(screen.getByTestId('combined-weight-select'), {
      target: { value: UPLOAD_HEAVY_PROFILE.name },
    });
    fireEvent.click(screen.getByTestId('save-combined-profile-btn'));

    await vi.waitFor(() => {
      expect(gateway.combinedProfiles.has('Night Upload')).toBe(true);
    });
    expect(await screen.findByTestId('combined-profile-card-Night Upload')).toBeDefined();
    expect(performUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionProfile: expect.objectContaining({ name: ECOMMERCE_PROFILE.name }),
        activeProfileName: ECOMMERCE_PROFILE.name,
        activeCombinedProfileName: 'Night Upload',
        trafficWeightProfile: expect.objectContaining({ name: UPLOAD_HEAVY_PROFILE.name }),
        traffic: ECOMMERCE_PROFILE.hourly['00:00'],
      })
    );
    const saved = gateway.combinedProfiles.get('Night Upload');
    expect(saved?.trafficProfile.name).toBe(ECOMMERCE_PROFILE.name);
    expect(saved?.weightProfile.name).toBe(UPLOAD_HEAVY_PROFILE.name);
  });

  it('applies a saved combined profile snapshot to the Internet node', async () => {
    const saved = makeCombined({
      name: 'Frozen Combo',
      trafficProfile: { name: 'Removed Traffic', hourly: { '00:00': 777 } },
      weightProfile: {
        name: 'Removed Weight',
        entries: [{ id: 'x', label: 'Upload', probability: 1, weight: 4 }],
      },
    });
    gateway.combinedProfiles.set(saved.name, saved);
    const performUpdate = vi.fn();

    await act(async () => {
      renderPanel(undefined, performUpdate);
    });
    await screen.findByTestId('combined-profile-card-Frozen Combo');
    fireEvent.click(screen.getByTestId('apply-combined-profile-Frozen Combo'));

    expect(performUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionProfile: expect.objectContaining({ name: 'Removed Traffic', hourly: { '00:00': 777 } }),
        activeProfileName: 'Removed Traffic',
        trafficWeightProfile: expect.objectContaining({ name: 'Removed Weight' }),
        activeCombinedProfileName: 'Frozen Combo',
        traffic: 777,
      })
    );
  });

  it('renames a combined profile in place by deleting the old snapshot', async () => {
    gateway.combinedProfiles.set('Old Combo', makeCombined({ name: 'Old Combo' }));
    const performUpdate = vi.fn();

    await act(async () => {
      renderPanel(undefined, performUpdate);
    });
    await screen.findByTestId('combined-profile-card-Old Combo');
    fireEvent.click(screen.getByLabelText('Edit Old Combo'));

    const nameInput = screen.getByTestId('combined-profile-name-input') as HTMLInputElement;
    expect(nameInput.value).toBe('Old Combo');
    fireEvent.change(nameInput, { target: { value: 'New Combo' } });
    fireEvent.click(screen.getByTestId('save-combined-profile-btn'));

    await vi.waitFor(() => {
      expect(gateway.combinedProfiles.has('New Combo')).toBe(true);
      expect(gateway.combinedProfiles.has('Old Combo')).toBe(false);
    });
    expect(await screen.findByTestId('combined-profile-card-New Combo')).toBeDefined();
    expect(performUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ activeCombinedProfileName: 'New Combo' })
    );
  });

  it('keeps a snapshot selectable when its source profiles no longer exist', async () => {
    const saved = makeCombined({
      name: 'Orphan Combo',
      trafficProfile: { name: 'Deleted Traffic', hourly: { '00:00': 321 } },
      weightProfile: { name: 'Deleted Weight', entries: [{ id: 'd', label: 'Bulk', probability: 1, weight: 2 }] },
    });
    gateway.combinedProfiles.set(saved.name, saved);

    await act(async () => {
      renderPanel();
    });
    await screen.findByTestId('combined-profile-card-Orphan Combo');
    fireEvent.click(screen.getByLabelText('Edit Orphan Combo'));

    expect((screen.getByTestId('combined-traffic-select') as HTMLSelectElement).value).toBe('Deleted Traffic');
    expect((screen.getByTestId('combined-weight-select') as HTMLSelectElement).value).toBe('Deleted Weight');
  });

  it('blocks saving when the combined profile name already exists', async () => {
    gateway.combinedProfiles.set('Taken', makeCombined({ name: 'Taken' }));

    await act(async () => {
      renderPanel();
    });
    await screen.findByTestId('combined-profile-card-Taken');

    fireEvent.change(screen.getByTestId('combined-profile-name-input'), {
      target: { value: 'Taken' },
    });

    expect(screen.getByTestId('combined-profile-name-error').textContent).toContain('Taken');
    expect((screen.getByTestId('save-combined-profile-btn') as HTMLButtonElement).disabled).toBe(true);
  });

  it('reports a save error and keeps the form when persistence fails', async () => {
    vi.spyOn(gateway, 'saveCombinedProfile').mockResolvedValueOnce(false);
    const performUpdate = vi.fn();

    await act(async () => {
      renderPanel(undefined, performUpdate);
    });
    await screen.findByText('Combine Traffic + Weight');

    fireEvent.change(screen.getByTestId('combined-profile-name-input'), {
      target: { value: 'Failing Combo' },
    });
    fireEvent.click(screen.getByTestId('save-combined-profile-btn'));

    const error = await screen.findByTestId('combined-profile-error');
    expect(error.textContent).toContain('Failed to save combined profile');
    expect(performUpdate).not.toHaveBeenCalled();
    expect(gateway.combinedProfiles.has('Failing Combo')).toBe(false);
  });

  it('reports delete errors and clears only the combined marker on successful delete', async () => {
    gateway.combinedProfiles.set('Delete Combo', makeCombined({ name: 'Delete Combo' }));
    const deleteSpy = vi.spyOn(gateway, 'deleteCombinedProfile').mockResolvedValueOnce(false);
    const performUpdate = vi.fn();

    await act(async () => {
      renderPanel(
        {
          id: 'int-1',
          type: 'Internet',
          data: { label: 'Internet', activeCombinedProfileName: 'Delete Combo' },
        },
        performUpdate
      );
    });
    await screen.findByTestId('combined-profile-card-Delete Combo');

    fireEvent.click(screen.getByLabelText('Delete Delete Combo'));
    const error = await screen.findByTestId('combined-profile-error');
    expect(error.textContent).toContain('Failed to delete combined profile');
    expect(gateway.combinedProfiles.has('Delete Combo')).toBe(true);
    expect(performUpdate).not.toHaveBeenCalled();

    deleteSpy.mockRestore();
    fireEvent.click(screen.getByLabelText('Delete Delete Combo'));
    await vi.waitFor(() => {
      expect(gateway.combinedProfiles.has('Delete Combo')).toBe(false);
    });
    await vi.waitFor(() => {
      expect(performUpdate).toHaveBeenCalledWith({ activeCombinedProfileName: undefined });
    });
  });

  it('disables applying combined profiles while simulation is running', async () => {
    useFlowStore.setState({ isSimulating: true });
    gateway.combinedProfiles.set('Sim Combo', makeCombined({ name: 'Sim Combo' }));

    await act(async () => {
      renderPanel();
    });
    await screen.findByTestId('combined-profile-card-Sim Combo');

    expect((screen.getByTestId('apply-combined-profile-Sim Combo') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('save-combined-profile-btn') as HTMLButtonElement).disabled).toBe(true);
  });

  it('normalizes combined profile payloads defensively', () => {
    expect(normalizeCombinedProfile(null)).toBeNull();
    expect(normalizeCombinedProfile({ name: '' })).toBeNull();
    expect(normalizeCombinedProfile({ name: 'No Traffic', weightProfile: UPLOAD_HEAVY_PROFILE })).toBeNull();
    expect(normalizeCombinedProfile({ name: 'No Weight', trafficProfile: ECOMMERCE_PROFILE })).toBeNull();

    const normalized = normalizeCombinedProfile({
      name: '  Valid  ',
      trafficProfile: { name: 'Traffic A', hourly: { '00:00': 1000 } },
      weightProfile: {
        name: 'Mix A',
        entries: [
          { label: 'Read', probability: 0.7, weight: 1 },
          { label: '', probability: 0.2, weight: 2 },
        ],
      },
      timestamp: 99,
    });

    expect(normalized).toEqual({
      name: 'Valid',
      timestamp: 99,
      trafficProfile: { name: 'Traffic A', hourly: { '00:00': 1000 } },
      weightProfile: {
        name: 'Mix A',
        entries: [{ id: 'tw-loaded-0-4', label: 'Read', probability: 0.7, weight: 1 }],
      },
    });
  });

  it('blocks names that resolve to the same profile file as an existing profile', async () => {
    gateway.combinedProfiles.set('Night Upload', makeCombined({ name: 'Night Upload' }));

    await act(async () => {
      renderPanel();
    });
    await screen.findByTestId('combined-profile-card-Night Upload');

    fireEvent.change(screen.getByTestId('combined-profile-name-input'), {
      target: { value: 'night upload!' },
    });

    expect(screen.getByTestId('combined-profile-name-error').textContent).toContain('Night Upload');
    expect((screen.getByTestId('save-combined-profile-btn') as HTMLButtonElement).disabled).toBe(true);
  });

  it('does not delete the saved profile when renaming to the same storage key', async () => {
    gateway.combinedProfiles.set('Old Combo', makeCombined({ name: 'Old Combo' }));
    const deleteSpy = vi.spyOn(gateway, 'deleteCombinedProfile');

    await act(async () => {
      renderPanel();
    });
    await screen.findByTestId('combined-profile-card-Old Combo');
    fireEvent.click(screen.getByLabelText('Edit Old Combo'));

    fireEvent.change(screen.getByTestId('combined-profile-name-input'), {
      target: { value: 'old combo' },
    });
    fireEvent.click(screen.getByTestId('save-combined-profile-btn'));

    await vi.waitFor(() => {
      expect(gateway.combinedProfiles.has('old combo')).toBe(true);
    });
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('keeps edit snapshots separately selectable from same-named live profiles', async () => {
    const saved = makeCombined({
      name: 'Collision Combo',
      trafficProfile: {
        name: ECOMMERCE_PROFILE.name,
        hourly: { '00:00': 9999 },
      },
      weightProfile: UPLOAD_HEAVY_PROFILE,
    });
    gateway.combinedProfiles.set(saved.name, saved);

    await act(async () => {
      renderPanel();
    });
    await screen.findByTestId('combined-profile-card-Collision Combo');
    fireEvent.click(screen.getByLabelText('Edit Collision Combo'));

    const trafficSelect = screen.getByTestId('combined-traffic-select') as HTMLSelectElement;
    expect(trafficSelect.value).toBe(`__snapshot__:${ECOMMERCE_PROFILE.name}`);
    const labels = Array.from(trafficSelect.options).map((option) => option.textContent);
    expect(labels).toContain(ECOMMERCE_PROFILE.name);
    expect(labels).toContain(`${ECOMMERCE_PROFILE.name} (snapshot)`);
    expect(screen.getByTestId('combined-profile-preview').textContent).toContain(
      (9999).toLocaleString()
    );

    fireEvent.change(trafficSelect, { target: { value: ECOMMERCE_PROFILE.name } });
    const livePeak = Math.max(...Object.values(ECOMMERCE_PROFILE.hourly));
    expect(screen.getByTestId('combined-profile-preview').textContent).toContain(
      livePeak.toLocaleString()
    );

    const weightSelect = screen.getByTestId('combined-weight-select') as HTMLSelectElement;
    expect(weightSelect.value).toBe(`__snapshot__:${UPLOAD_HEAVY_PROFILE.name}`);
    const weightLabels = Array.from(weightSelect.options).map((option) => option.textContent);
    expect(weightLabels).toContain(UPLOAD_HEAVY_PROFILE.name);
    expect(weightLabels).toContain(`${UPLOAD_HEAVY_PROFILE.name} (snapshot)`);
  });
});
