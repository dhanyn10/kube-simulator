import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import React from 'react';
import { DetachedTrafficProfile } from '@/features/config/DetachedTrafficProfile';
import { AppDetachedView } from '@/AppDetachedView';
import { ECOMMERCE_PROFILE } from '@/features/config';
import { useFlowStore } from '@/store/useFlowStore';
import { setBackendGateway, resetBackendGateway, MockBackendGateway } from '@/gateway';

const mockBroadcastAttachInternetProfileModal = vi.fn();
const mockBroadcastCloseInternetProfileModal = vi.fn();
const mockBroadcastTrafficProfileDetachedClosed = vi.fn();
const mockBroadcastUpdateNodeData = vi.fn();
const mockBroadcastSimulationControl = vi.fn();

vi.mock('@/hooks/useSidebarSync', () => ({
  useSidebarSync: () => ({
    broadcastAttachInternetProfileModal: mockBroadcastAttachInternetProfileModal,
    broadcastCloseInternetProfileModal: mockBroadcastCloseInternetProfileModal,
    broadcastTrafficProfileDetachedClosed: mockBroadcastTrafficProfileDetachedClosed,
    broadcastUpdateNodeData: mockBroadcastUpdateNodeData,
    broadcastSimulationControl: mockBroadcastSimulationControl,
  }),
}));

const mockGetInternetProfiles = vi.fn();
const mockSaveInternetProfile = vi.fn();
const mockDeleteInternetProfile = vi.fn();

describe('DetachedTrafficProfile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setBackendGateway(new MockBackendGateway());
    mockGetInternetProfiles.mockResolvedValue([]);
    mockSaveInternetProfile.mockResolvedValue(true);
    mockDeleteInternetProfile.mockResolvedValue(true);
    (globalThis as any).go = {
      main: {
        App: {
          GetInternetProfiles: mockGetInternetProfiles,
          SaveInternetProfile: mockSaveInternetProfile,
          DeleteInternetProfile: mockDeleteInternetProfile,
          OpenTrafficProfileWindow: vi.fn().mockResolvedValue(true),
        },
      },
    };
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { label: 'Internet', activeProfileName: '', connectionProfile: undefined },
        } as any,
      ],
      edges: [],
      activeSimulationEdges: [],
      isSimulating: false,
      internetProfileTargetId: 'net-1',
      isInternetProfileModalDetached: true,
      isInternetProfileModalOpen: true,
    });
  });

  it('renders the detached Traffic Profile shell and forwards attach/close requests', async () => {
    const closeSpy = vi.fn();
    const originalClose = (globalThis as any).close;
    (globalThis as any).close = closeSpy;

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    expect(screen.getByTestId('traffic-profile-modal-detached')).toBeDefined();
    expect(screen.getByText('Traffic Profile')).toBeDefined();

    fireEvent.click(screen.getByTestId('attach-traffic-profile-btn'));
    expect(mockBroadcastAttachInternetProfileModal).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('close-traffic-profile-window-btn'));
    expect(mockBroadcastCloseInternetProfileModal).toHaveBeenCalled();

    await vi.waitFor(() => expect(closeSpy).toHaveBeenCalled());
    (globalThis as any).close = originalClose;
  });

  it('notifies the main window when the detached popup closes manually', async () => {
    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    await act(async () => {
      globalThis.dispatchEvent(new Event('pagehide'));
      globalThis.dispatchEvent(new Event('beforeunload'));
    });

    expect(mockBroadcastTrafficProfileDetachedClosed).toHaveBeenCalledTimes(1);
  });

  it('does not notify the main window on intentional attach or close', async () => {
    const closeSpy = vi.fn();
    const originalClose = (globalThis as any).close;
    (globalThis as any).close = closeSpy;

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('attach-traffic-profile-btn'));
      globalThis.dispatchEvent(new Event('pagehide'));
    });

    expect(mockBroadcastTrafficProfileDetachedClosed).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(closeSpy).toHaveBeenCalled());
    (globalThis as any).close = originalClose;
  });

  it('applies profile updates locally and broadcasts them to the main window', async () => {
    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    const applyButton = screen.getByRole('button', { name: /Apply Profile|Apply/i });
    await act(async () => {
      fireEvent.click(applyButton);
    });

    expect(mockBroadcastUpdateNodeData).toHaveBeenCalledWith(
      'net-1',
      expect.objectContaining({ activeProfileName: ECOMMERCE_PROFILE.name })
    );
    expect(useFlowStore.getState().nodes[0].data.activeProfileName).toBe(ECOMMERCE_PROFILE.name);
  });

  it('forwards simulation playback controls to the main window and reflects synced state', async () => {
    useFlowStore.setState({
      nodes: [
        {
          id: 'net-1',
          type: 'Internet',
          data: { label: 'Internet', connectionProfile: { name: 'E-Commerce' } },
        } as any,
      ],
      isSimulating: false,
      isPaused: false,
      simulationSpeed: 1,
      savedResourceLimits: [],
    });

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    const controls = screen.getByTestId('traffic-profile-simulation-controls');
    expect(controls).toBeDefined();
    fireEvent.click(within(controls).getByRole('button', { name: /play/i }));
    expect(mockBroadcastSimulationControl).toHaveBeenCalledWith('start');

    await act(async () => {
      useFlowStore.setState({ isSimulating: true });
    });
    fireEvent.click(within(controls).getByRole('button', { name: /pause/i }));
    fireEvent.click(within(controls).getByRole('button', { name: /stop/i }));
    fireEvent.click(within(controls).getByTestId('speed-btn-5x'));
    expect(mockBroadcastSimulationControl).toHaveBeenCalledWith('pause');
    expect(mockBroadcastSimulationControl).toHaveBeenCalledWith('stop');
    expect(mockBroadcastSimulationControl).toHaveBeenCalledWith('speed', 5);
  });

  it('is rendered by AppDetachedView in traffic-profile mode', async () => {
    await act(async () => {
      render(<AppDetachedView mode="traffic-profile" syncActions={{}} />);
    });
    expect(screen.getByTestId('traffic-profile-modal-detached')).toBeDefined();
    expect(screen.getByText('Traffic Profile')).toBeDefined();
  });

  afterEach(() => {
    resetBackendGateway();
  });
});
