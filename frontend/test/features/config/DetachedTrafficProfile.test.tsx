import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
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

vi.mock('@/hooks/useSidebarSync', () => ({
  useSidebarSync: () => ({
    broadcastAttachInternetProfileModal: mockBroadcastAttachInternetProfileModal,
    broadcastCloseInternetProfileModal: mockBroadcastCloseInternetProfileModal,
    broadcastTrafficProfileDetachedClosed: mockBroadcastTrafficProfileDetachedClosed,
    broadcastUpdateNodeData: mockBroadcastUpdateNodeData,
  }),
}));

const mockGetInternetProfiles = vi.fn();
const mockSaveInternetProfile = vi.fn();
const mockDeleteInternetProfile = vi.fn();

const stubWindowProperties = (overrides: Record<string, unknown>) => {
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  return () => {
    for (const [key, descriptor] of originals) {
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        delete (globalThis as any)[key];
      }
    }
  };
};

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
    expect(screen.getByText('Internet Connection Profile')).toBeDefined();

    fireEvent.click(screen.getByTestId('attach-traffic-profile-btn'));
    expect(mockBroadcastAttachInternetProfileModal).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('close-traffic-profile-window-btn'));
    expect(mockBroadcastCloseInternetProfileModal).toHaveBeenCalled();

    await vi.waitFor(() => expect(closeSpy).toHaveBeenCalled());
    (globalThis as any).close = originalClose;
  });

  it('maximizes the detached window from the header action aligned with Attach and Close', async () => {
    const gateway = new MockBackendGateway();
    const maximizeSpy = vi.spyOn(gateway, 'maximizeWindow');
    setBackendGateway(gateway);

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    const maximizeButton = screen.getByTestId('maximize-traffic-profile-window-btn');
    expect(maximizeButton.getAttribute('aria-label')).toContain('Maximize');
    fireEvent.click(maximizeButton);

    expect(maximizeSpy).toHaveBeenCalledTimes(1);
    expect(maximizeButton.getAttribute('aria-label')).toContain('Restore');
  });

  it('restores popup bounds and handles browser popup edge cases', async () => {
    const originalMoveTo = (globalThis as any).moveTo;
    const originalResizeTo = (globalThis as any).resizeTo;
    const moveTo = vi.fn();
    const resizeTo = vi.fn();
    (globalThis as any).moveTo = moveTo;
    (globalThis as any).resizeTo = resizeTo;

    try {
      await act(async () => {
        render(<DetachedTrafficProfile />);
      });

      const maximizeButton = screen.getByTestId('maximize-traffic-profile-window-btn');
      fireEvent.click(maximizeButton);
      expect(moveTo).toHaveBeenCalledWith(
        globalThis.screenX ?? globalThis.screen.availLeft ?? 0,
        globalThis.screen.availTop ?? 0
      );
      expect(resizeTo).toHaveBeenCalledWith(
        globalThis.outerWidth || globalThis.screen.availWidth || globalThis.screen.width,
        globalThis.screen.availHeight || globalThis.screen.height
      );

      fireEvent.click(maximizeButton);
      expect(moveTo).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number));
      expect(resizeTo).toHaveBeenCalledTimes(2);
      expect(maximizeButton.getAttribute('aria-label')).toContain('Maximize');
    } finally {
      (globalThis as any).moveTo = originalMoveTo;
      (globalThis as any).resizeTo = originalResizeTo;
    }
  });

  it('handles missing or throwing popup resize APIs without crashing', async () => {
    const originalMoveTo = (globalThis as any).moveTo;
    const originalResizeTo = (globalThis as any).resizeTo;

    try {
      (globalThis as any).moveTo = undefined;
      (globalThis as any).resizeTo = undefined;

      await act(async () => {
        render(<DetachedTrafficProfile />);
      });

      const maximizeButton = screen.getByTestId('maximize-traffic-profile-window-btn');
      expect(() => fireEvent.click(maximizeButton)).not.toThrow();
      expect(maximizeButton.getAttribute('aria-label')).toContain('Restore');

      (globalThis as any).moveTo = vi.fn(() => {
        throw new Error('blocked');
      });
      (globalThis as any).resizeTo = vi.fn(() => {
        throw new Error('blocked');
      });
      expect(() => fireEvent.click(maximizeButton)).not.toThrow();
      expect(maximizeButton.getAttribute('aria-label')).toContain('Maximize');
      expect(() => fireEvent.click(maximizeButton)).not.toThrow();
      expect(maximizeButton.getAttribute('aria-label')).toContain('Restore');
    } finally {
      (globalThis as any).moveTo = originalMoveTo;
      (globalThis as any).resizeTo = originalResizeTo;
    }
  });

  it('uses zeroed fallbacks when popup geometry and available screen fields are missing', async () => {
    const moveTo = vi.fn();
    const resizeTo = vi.fn();
    const restore = stubWindowProperties({
      moveTo,
      resizeTo,
      screenX: undefined,
      screenY: undefined,
      outerWidth: undefined,
      outerHeight: undefined,
      screen: { width: 1200, height: 800 },
    });

    try {
      await act(async () => {
        render(<DetachedTrafficProfile />);
      });

      const maximizeButton = screen.getByTestId('maximize-traffic-profile-window-btn');
      fireEvent.click(maximizeButton);
      expect(moveTo).toHaveBeenCalledWith(0, 0);
      expect(resizeTo).toHaveBeenCalledWith(1200, 800);

      fireEvent.click(maximizeButton);
      expect(moveTo).toHaveBeenLastCalledWith(0, 0);
      expect(resizeTo).toHaveBeenLastCalledWith(0, 0);
    } finally {
      restore();
    }
  });

  it('renders detached header actions in light mode', async () => {
    useFlowStore.setState({ colorMode: 'light' });

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    expect(screen.getByTestId('attach-traffic-profile-btn')).toBeDefined();
    expect(screen.getByTestId('maximize-traffic-profile-window-btn')).toBeDefined();
    expect(screen.getByTestId('close-traffic-profile-window-btn')).toBeDefined();
  });

  it('skips browser popup resizing inside the Wails desktop runtime', async () => {
    const originalMoveTo = (globalThis as any).moveTo;
    const originalResizeTo = (globalThis as any).resizeTo;
    const moveTo = vi.fn();
    const resizeTo = vi.fn();
    (globalThis as any).moveTo = moveTo;
    (globalThis as any).resizeTo = resizeTo;
    (globalThis as any).chrome = { webview: { postMessage: () => {} } };

    try {
      await act(async () => {
        render(<DetachedTrafficProfile />);
      });

      fireEvent.click(screen.getByTestId('maximize-traffic-profile-window-btn'));
      expect(moveTo).not.toHaveBeenCalled();
      expect(resizeTo).not.toHaveBeenCalled();
    } finally {
      delete (globalThis as any).chrome;
      (globalThis as any).moveTo = originalMoveTo;
      (globalThis as any).resizeTo = originalResizeTo;
    }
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

  it('falls back to the Internet node when no target id is set', async () => {
    useFlowStore.setState({ internetProfileTargetId: null });

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    expect(screen.getByTestId('traffic-profile-modal-detached')).toBeDefined();
  });

  it('falls back to the store target id when no internet node is found', async () => {
    useFlowStore.setState({
      nodes: [{ id: 'pod-1', type: 'Pod', data: { label: 'pod' } } as any],
      internetProfileTargetId: 'net-target',
    });

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    const applyButton = screen.getByRole('button', { name: /Apply Profile|Apply/i });
    await act(async () => {
      fireEvent.click(applyButton);
    });

    expect(mockBroadcastUpdateNodeData).toHaveBeenCalledWith(
      'net-target',
      expect.objectContaining({ activeProfileName: ECOMMERCE_PROFILE.name })
    );
  });

  it('returns early when neither a selected node nor a target id exists', async () => {
    useFlowStore.setState({
      nodes: [],
      internetProfileTargetId: null,
    });

    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    const applyButton = screen.getByRole('button', { name: /Apply Profile|Apply/i });
    await act(async () => {
      fireEvent.click(applyButton);
    });

    expect(mockBroadcastUpdateNodeData).not.toHaveBeenCalled();
  });

  it('saves and applies combined profiles from the detached Combine tab and broadcasts updates', async () => {
    await act(async () => {
      render(<DetachedTrafficProfile />);
    });

    fireEvent.click(screen.getByTestId('internet-profile-tab-combine'));
    await screen.findByText('Combine Traffic + Weight');

    fireEvent.change(screen.getByTestId('combined-profile-name-input'), {
      target: { value: 'Detached Combo' },
    });
    fireEvent.change(screen.getByTestId('combined-weight-select'), {
      target: { value: 'Upload Heavy' },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('save-combined-profile-btn'));
    });

    await vi.waitFor(() => {
      expect(mockBroadcastUpdateNodeData).toHaveBeenCalledWith(
        'net-1',
        expect.objectContaining({
          activeCombinedProfileName: 'Detached Combo',
          trafficWeightProfile: expect.objectContaining({ name: 'Upload Heavy' }),
        })
      );
    });
  });

  it('is rendered by AppDetachedView in traffic-profile mode', async () => {
    await act(async () => {
      render(<AppDetachedView mode="traffic-profile" syncActions={{}} />);
    });
    expect(screen.getByTestId('traffic-profile-modal-detached')).toBeDefined();
    expect(screen.getByText('Internet Connection Profile')).toBeDefined();
  });

  afterEach(() => {
    resetBackendGateway();
  });
});
