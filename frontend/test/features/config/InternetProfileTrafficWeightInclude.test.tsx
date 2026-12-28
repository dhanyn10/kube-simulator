import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MockBackendGateway, setBackendGateway, resetBackendGateway } from '@/gateway';
import { InternetProfileTrafficWeightInclude } from '@/features/config/InternetProfileTrafficWeightInclude';
import {
  TRAFFIC_WEIGHT_PRESETS,
  UPLOAD_HEAVY_PROFILE,
  WEB_MIXED_PROFILE,
} from '@/features/config/trafficWeightProfilePresets';

const SAVED_CUSTOM_PROFILE = {
  name: 'Saved Custom Mix',
  entries: [{ id: 'saved-1', label: 'Saved Action', probability: 1, weight: 4 }],
};

const renderInclude = (
  overrides: Partial<{
    selectedNode: any;
    performUpdate: (updates: any) => void;
    isDark: boolean;
    isSimulating: boolean;
  }> = {}
) => {
  const props = {
    selectedNode: { id: 'int-1', type: 'Internet', data: { label: 'Internet' } },
    performUpdate: vi.fn(),
    isDark: true,
    isSimulating: false,
    ...overrides,
  };
  render(<InternetProfileTrafficWeightInclude {...props} />);
  return props;
};

describe('InternetProfileTrafficWeightInclude', () => {
  let gateway: MockBackendGateway;

  beforeEach(() => {
    gateway = new MockBackendGateway();
    gateway.trafficWeightProfiles.set(SAVED_CUSTOM_PROFILE.name, SAVED_CUSTOM_PROFILE);
    setBackendGateway(gateway);
  });

  afterEach(() => {
    resetBackendGateway();
  });

  it('renders the optional selector with presets and saved weight profiles', async () => {
    const { performUpdate } = renderInclude();

    expect(screen.getByTestId('traffic-weight-include')).toBeDefined();
    expect(screen.getByText('Include Weight Profile')).toBeDefined();
    expect(screen.getByText('Optional')).toBeDefined();

    const select = screen.getByTestId('traffic-weight-include-select') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(screen.getByText('None (Uniform ×1)')).toBeDefined();
    expect(await screen.findByText(SAVED_CUSTOM_PROFILE.name)).toBeDefined();
    expect(screen.getByText(WEB_MIXED_PROFILE.name)).toBeDefined();
    expect(screen.getByText(UPLOAD_HEAVY_PROFILE.name)).toBeDefined();
    expect(performUpdate).not.toHaveBeenCalled();
  });

  it('applies a cloned weight preset through performUpdate', async () => {
    const { performUpdate } = renderInclude();
    const select = screen.getByTestId('traffic-weight-include-select');

    fireEvent.change(select, { target: { value: UPLOAD_HEAVY_PROFILE.name } });

    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: UPLOAD_HEAVY_PROFILE,
    });
    const applied = performUpdate.mock.calls[0][0].trafficWeightProfile;
    expect(applied).not.toBe(UPLOAD_HEAVY_PROFILE);
    expect(applied).not.toBe(TRAFFIC_WEIGHT_PRESETS[1]);
    expect(applied.entries).not.toBe(UPLOAD_HEAVY_PROFILE.entries);
  });

  it('applies a saved custom weight profile', async () => {
    const { performUpdate } = renderInclude();
    await screen.findByText(SAVED_CUSTOM_PROFILE.name);

    fireEvent.change(screen.getByTestId('traffic-weight-include-select'), {
      target: { value: SAVED_CUSTOM_PROFILE.name },
    });

    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: SAVED_CUSTOM_PROFILE,
    });
  });

  it('shows the active weight profile and clears it when None is selected', async () => {
    const { performUpdate } = renderInclude({
      selectedNode: {
        id: 'int-1',
        type: 'Internet',
        data: { label: 'Internet', trafficWeightProfile: WEB_MIXED_PROFILE },
      },
      isDark: false,
    });

    const select = screen.getByTestId('traffic-weight-include-select') as HTMLSelectElement;
    expect(select.value).toBe(WEB_MIXED_PROFILE.name);
    expect(screen.getAllByText(WEB_MIXED_PROFILE.name).length).toBeGreaterThan(0);

    fireEvent.change(select, { target: { value: '' } });
    expect(performUpdate).toHaveBeenCalledWith({ trafficWeightProfile: undefined });
  });

  it('clears an active combined profile when selecting or clearing a weight profile', async () => {
    const { performUpdate } = renderInclude({
      selectedNode: {
        id: 'int-1',
        type: 'Internet',
        data: {
          label: 'Internet',
          trafficWeightProfile: WEB_MIXED_PROFILE,
          activeCombinedProfileName: 'Combined Mix',
        },
      },
    });

    const select = screen.getByTestId('traffic-weight-include-select');

    fireEvent.change(select, { target: { value: UPLOAD_HEAVY_PROFILE.name } });
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: UPLOAD_HEAVY_PROFILE,
      activeCombinedProfileName: undefined,
    });

    performUpdate.mockClear();
    fireEvent.change(select, { target: { value: '' } });
    expect(performUpdate).toHaveBeenCalledWith({
      trafficWeightProfile: undefined,
      activeCombinedProfileName: undefined,
    });
  });

  it('keeps an active weight profile available even when it is not in the loaded options', async () => {
    const unsavedActive = {
      name: 'Unsaved Active Mix',
      entries: [{ id: 'unsaved-1', label: 'Unsaved', probability: 1, weight: 2 }],
    };
    renderInclude({
      selectedNode: {
        id: 'int-1',
        type: 'Internet',
        data: { label: 'Internet', trafficWeightProfile: unsavedActive },
      },
    });
    await screen.findByText(SAVED_CUSTOM_PROFILE.name);

    const select = screen.getByTestId('traffic-weight-include-select') as HTMLSelectElement;
    expect(select.value).toBe('Unsaved Active Mix');
    expect(screen.getAllByText('Unsaved Active Mix').length).toBeGreaterThan(0);
  });

  it('disables changing weight profiles while simulation is running', async () => {
    const { performUpdate } = renderInclude({ isSimulating: true });

    const select = screen.getByTestId('traffic-weight-include-select') as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(select.title).toContain('Pause or stop simulation');

    fireEvent.change(select, { target: { value: UPLOAD_HEAVY_PROFILE.name } });
    expect(performUpdate).not.toHaveBeenCalled();
  });

  it('handles selection changes even if the profile list changes mid-flight', async () => {
    let resolveProfiles: (profiles: any[]) => void = () => {};
    const pendingProfiles = new Promise<any[]>((resolve) => {
      resolveProfiles = resolve;
    });
    vi.spyOn(gateway, 'getTrafficWeightProfiles').mockReturnValueOnce(pendingProfiles);

    const { performUpdate } = renderInclude({
      selectedNode: {
        id: 'int-1',
        type: 'Internet',
        data: { label: 'Internet', trafficWeightProfile: WEB_MIXED_PROFILE },
      },
    });

    const select = screen.getByTestId('traffic-weight-include-select') as HTMLSelectElement;
    await act(async () => {
      resolveProfiles([]);
    });

    const missingOption = document.createElement('option');
    missingOption.value = 'Missing Profile';
    missingOption.textContent = 'Missing Profile';
    select.appendChild(missingOption);
    fireEvent.change(select, { target: { value: 'Missing Profile' } });
    expect(performUpdate).not.toHaveBeenCalled();
  });

  it('does not update after unmounting before saved profiles finish loading', async () => {
    let resolveProfiles: (profiles: any[]) => void = () => {};
    const pendingProfiles = new Promise<any[]>((resolve) => {
      resolveProfiles = resolve;
    });
    vi.spyOn(gateway, 'getTrafficWeightProfiles').mockReturnValueOnce(pendingProfiles);

    const { unmount } = render(
      <InternetProfileTrafficWeightInclude
        selectedNode={{ id: 'int-1', type: 'Internet', data: {} }}
        performUpdate={vi.fn()}
        isDark
        isSimulating={false}
      />
    );
    unmount();

    await act(async () => {
      resolveProfiles([SAVED_CUSTOM_PROFILE]);
    });
    expect(screen.queryByTestId('traffic-weight-include-select')).toBeNull();
  });
});
