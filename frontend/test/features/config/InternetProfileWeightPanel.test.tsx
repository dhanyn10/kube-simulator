import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useFlowStore } from '@/store/useFlowStore';
import { MockBackendGateway, setBackendGateway, resetBackendGateway } from '@/gateway';
import { InternetProfileWeightPanel } from '@/features/config/InternetProfileWeightPanel';
import { TRAFFIC_WEIGHT_PRESETS, WEB_MIXED_PROFILE } from '@/features/config/trafficWeightProfilePresets';
import { normalizeTrafficWeightProfile } from '@/features/config/trafficWeightProfilePersistence';

const renderPanel = (selectedNode: any, performUpdate = vi.fn()) =>
  render(
    <InternetProfileWeightPanel
      isOpen
      selectedNode={selectedNode}
      performUpdate={performUpdate}
    />
  );

describe('InternetProfileWeightPanel', () => {
  const performUpdate = vi.fn();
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

  it('renders the preset profile gallery for the Internet node', async () => {
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });

    expect(await screen.findByText('Weight Profiles')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-card-Web Mixed')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-card-Upload Heavy')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-card-Compute / PoW Heavy')).toBeDefined();
  });

  it('applies a preset profile to the selected Internet node', async () => {
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByTestId('apply-traffic-weight-Upload Heavy'));

    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: TRAFFIC_WEIGHT_PRESETS[1],
    });
  });

  it('shows the active profile summary and allows clearing it', async () => {
    const selectedNode = {
      id: 'int-1',
      type: 'Internet',
      data: { label: 'Internet', trafficWeightProfile: WEB_MIXED_PROFILE },
    };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    expect(screen.getAllByText('Read / Login').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('clear-traffic-weight-btn'));

    expect(performUpdate).toHaveBeenCalledWith({ trafficWeightProfile: undefined });
  });

  it('creates, saves and applies a custom profile', async () => {
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    expect(screen.getByText('Profile Name')).toBeDefined();

    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'My Custom Mix' } });

    fireEvent.click(screen.getByTestId('save-traffic-weight-profile-btn'));

    await vi.waitFor(() => {
      expect(performUpdate).toHaveBeenCalledWith({
        trafficWeightProfile: expect.objectContaining({
          name: 'My Custom Mix',
          entries: expect.arrayContaining([
            expect.objectContaining({ label: 'Read / Login', probability: 0.7, weight: 1 }),
            expect.objectContaining({ label: 'Light Action', probability: 0.2, weight: 3 }),
            expect.objectContaining({ label: 'Upload / KTP Record', probability: 0.1, weight: 6 }),
          ]),
        }),
      });
    });
    expect(gateway.trafficWeightProfiles.has('My Custom Mix')).toBe(true);
  });

  it('renames a saved custom weight profile in place by deleting the old entry', async () => {
    gateway.trafficWeightProfiles.set('Old Mix', {
      name: 'Old Mix',
      entries: [{ id: 'old-1', label: 'Read', probability: 1, weight: 2 }],
    });
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByLabelText('Edit Old Mix'));
    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Renamed Mix' } });
    fireEvent.click(screen.getByTestId('save-traffic-weight-profile-btn'));

    await vi.waitFor(() => {
      expect(performUpdate).toHaveBeenCalledWith({
        trafficWeightProfile: expect.objectContaining({ name: 'Renamed Mix' }),
      });
    });
    expect(gateway.trafficWeightProfiles.has('Old Mix')).toBe(false);
    expect(gateway.trafficWeightProfiles.has('Renamed Mix')).toBe(true);
  });

  it('blocks saving a weight profile whose name already exists', async () => {
    gateway.trafficWeightProfiles.set('Existing Mix', {
      name: 'Existing Mix',
      entries: [{ id: 'existing-1', label: 'Read', probability: 1, weight: 2 }],
    });
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Existing Mix' } });

    expect(screen.getByTestId('traffic-weight-name-error').textContent).toContain('Existing Mix');
    expect((screen.getByTestId('save-traffic-weight-profile-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(performUpdate).not.toHaveBeenCalled();
  });

  it('cancels an active draft and returns to the gallery', async () => {
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    expect(screen.getByText('Profile Name')).toBeDefined();

    fireEvent.click(screen.getByText('Back to Weight Profiles'));

    expect(screen.queryByText('Profile Name')).toBeNull();
    expect(screen.getByText('Weight Profiles')).toBeDefined();
  });

  it('notifies when a draft becomes active and when it is saved', async () => {
    const onDraftChange = vi.fn();
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      render(
        <InternetProfileWeightPanel
          isOpen
          selectedNode={selectedNode}
          performUpdate={performUpdate}
          onDraftChange={onDraftChange}
        />
      );
    });
    await screen.findByText('Weight Profiles');

    expect(onDraftChange).toHaveBeenLastCalledWith(false);

    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    expect(onDraftChange).toHaveBeenLastCalledWith(true);

    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Tracked Draft' } });
    fireEvent.click(screen.getByTestId('save-traffic-weight-profile-btn'));

    await vi.waitFor(() => {
      expect(onDraftChange).toHaveBeenLastCalledWith(false);
    });
  });

  it('keeps the editor open and reports an error when saving a weight profile fails', async () => {
    vi.spyOn(gateway, 'saveTrafficWeightProfile').mockResolvedValueOnce(false);
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByTestId('create-traffic-weight-profile-btn'));
    const nameInput = document.getElementById('traffic-weight-profile-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Failing Mix' } });
    fireEvent.click(screen.getByTestId('save-traffic-weight-profile-btn'));

    const error = await screen.findByTestId('traffic-weight-save-error');
    expect(error.textContent).toContain('Failed to save weight profile');
    expect(document.getElementById('traffic-weight-profile-name')).not.toBeNull();
    expect((screen.getByTestId('save-traffic-weight-profile-btn') as HTMLButtonElement).disabled).toBe(false);
    expect(performUpdate).not.toHaveBeenCalled();
    expect(gateway.trafficWeightProfiles.has('Failing Mix')).toBe(false);
  });

  it('reports an error and keeps the applied profile when deleting a weight profile fails', async () => {
    const activeProfile = {
      name: 'Delete Me',
      entries: [{ id: 'del-1', label: 'Read', probability: 1, weight: 2 }],
    };
    gateway.trafficWeightProfiles.set('Delete Me', activeProfile);
    vi.spyOn(gateway, 'deleteTrafficWeightProfile').mockResolvedValueOnce(false);
    const selectedNode = {
      id: 'int-1',
      type: 'Internet',
      data: { label: 'Internet', trafficWeightProfile: activeProfile },
    };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByLabelText('Delete Delete Me'));

    const error = await screen.findByTestId('traffic-weight-action-error');
    expect(error.textContent).toContain('Failed to delete weight profile');
    expect(performUpdate).not.toHaveBeenCalled();
    expect(gateway.trafficWeightProfiles.has('Delete Me')).toBe(true);
  });

  it('disables applying profiles while simulation is running', async () => {
    useFlowStore.setState({ isSimulating: true });
    const selectedNode = { id: 'int-1', type: 'Internet', data: { label: 'Internet' } };

    await act(async () => {
      renderPanel(selectedNode, performUpdate);
    });
    await screen.findByText('Weight Profiles');

    const applyButton = screen.getByTestId('apply-traffic-weight-Web Mixed') as HTMLButtonElement;
    expect(applyButton.disabled).toBe(true);
  });

  it('normalizes persisted traffic weight profile payloads defensively', () => {
    expect(normalizeTrafficWeightProfile(null)).toBeNull();
    expect(normalizeTrafficWeightProfile({ name: '' })).toBeNull();

    const normalized = normalizeTrafficWeightProfile({
      name: 'Persisted',
      entries: [
        { label: 'Read', probability: 0.7, weight: 1 },
        { label: '', probability: 0.2, weight: 2 },
        { label: 'Bad', probability: -1, weight: 2 },
        { label: 'Bad Weight', probability: 0.3, weight: -2 },
      ],
      timestamp: 123,
    });

    expect(normalized).toEqual({
      name: 'Persisted',
      timestamp: 123,
      entries: [{ id: 'tw-loaded-0-4', label: 'Read', probability: 0.7, weight: 1 }],
    });
  });
});
