import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useFlowStore } from '@/store/useFlowStore';
import { MockBackendGateway, setBackendGateway, resetBackendGateway } from '@/gateway';
import { TrafficWeightSection } from '@/features/config/TrafficWeightSection';
import { TRAFFIC_WEIGHT_PRESETS, WEB_MIXED_PROFILE } from '@/features/config/trafficWeightProfilePresets';
import { normalizeTrafficWeightProfile } from '@/features/config/trafficWeightProfilePersistence';

describe('TrafficWeightSection and modal', () => {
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

  it('shows the uniform fallback and opens the profile gallery', async () => {
    const selectedNode = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };

    await act(async () => {
      render(<TrafficWeightSection selectedNode={selectedNode} performUpdate={performUpdate} />);
    });

    expect(screen.getByText('Uniform (1×)')).toBeDefined();
    fireEvent.click(screen.getByTestId('open-traffic-weight-modal-btn'));

    expect(await screen.findByText('Weight Profiles')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-card-Web Mixed')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-card-Upload Heavy')).toBeDefined();
    expect(screen.getByTestId('traffic-weight-card-Compute / PoW Heavy')).toBeDefined();
  });

  it('applies a preset profile to the selected workload', async () => {
    const selectedNode = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };

    await act(async () => {
      render(<TrafficWeightSection selectedNode={selectedNode} performUpdate={performUpdate} />);
    });
    fireEvent.click(screen.getByTestId('open-traffic-weight-modal-btn'));
    await screen.findByText('Weight Profiles');

    fireEvent.click(screen.getByTestId('apply-traffic-weight-Upload Heavy'));

    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: TRAFFIC_WEIGHT_PRESETS[1],
    });
  });

  it('renders the active profile summary and allows clearing it', async () => {
    const selectedNode = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'web', trafficWeightProfile: WEB_MIXED_PROFILE },
    };

    await act(async () => {
      render(<TrafficWeightSection selectedNode={selectedNode} performUpdate={performUpdate} />);
    });

    expect(screen.getByText('Web Mixed')).toBeDefined();
    expect(screen.getByText('Read / Login 70% ×1')).toBeDefined();

    fireEvent.click(screen.getByTestId('open-traffic-weight-modal-btn'));
    await screen.findByText('Weight Profiles');
    fireEvent.click(screen.getByTestId('clear-traffic-weight-btn'));

    expect(performUpdate).toHaveBeenCalledWith({ trafficWeightProfile: undefined });
  });

  it('creates, saves and applies a custom profile', async () => {
    const selectedNode = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };

    await act(async () => {
      render(<TrafficWeightSection selectedNode={selectedNode} performUpdate={performUpdate} />);
    });
    fireEvent.click(screen.getByTestId('open-traffic-weight-modal-btn'));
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

  it('disables applying profiles while simulation is running', async () => {
    useFlowStore.setState({ isSimulating: true });
    const selectedNode = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };

    await act(async () => {
      render(<TrafficWeightSection selectedNode={selectedNode} performUpdate={performUpdate} />);
    });
    fireEvent.click(screen.getByTestId('open-traffic-weight-modal-btn'));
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
