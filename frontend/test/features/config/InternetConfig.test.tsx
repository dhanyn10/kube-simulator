import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { InternetConfig } from '@/features/config/InternetConfig';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { flushAnimationFrame } from '../../animationFrameHelpers';

describe('InternetConfig', () => {
  const performUpdate = vi.fn();
  const toggleVisibility = vi.fn();

  const selectedNode = {
    id: 'int1',
    type: 'Internet',
    data: {
      label: 'Internet',
      traffic: 5000,
      displaySettings: { traffic: true }
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      isSimulating: false,
      nodes: [],
      edges: [],
      isInternetProfileModalOpen: false,
      isInternetProfileModalDetached: false,
      internetProfileTargetId: null,
    });
  });

  it('renders permanently open sections without Advanced Options toggle', () => {
    render(
      <InternetConfig
        selectedNode={selectedNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.queryByText('Advanced Options')).toBeNull();
    expect(screen.getByText('Explore More')).toBeDefined();
    expect(screen.getByText('Data Traffic')).toBeDefined();
    expect(screen.getByText('Weight Profile')).toBeDefined();
    expect(screen.getByTestId('open-traffic-weight-modal-btn')).toBeDefined();
    const numInput = screen.getByTestId('traffic-numeric-input') as HTMLInputElement;
    expect(numInput.value).toBe('5000');
    expect(screen.getByText('req/min')).toBeDefined();
    expect(screen.queryByText('Data Duration')).toBeNull();
  });

  it('opens Explore More in detached Traffic Profile mode by default', async () => {
    const openSpy = vi.spyOn(getBackendGateway(), 'openTrafficProfileWindow').mockResolvedValue(true);
    try {
      render(
        <InternetConfig
          selectedNode={selectedNode}
          performUpdate={performUpdate}
          toggleVisibility={toggleVisibility}
        />
      );

      await act(async () => {
        fireEvent.click(screen.getByText('Explore More'));
        await Promise.resolve();
      });

      expect(openSpy).toHaveBeenCalled();
      const state = useFlowStore.getState();
      expect(state.isInternetProfileModalDetached).toBe(true);
      expect(state.isInternetProfileModalOpen).toBe(true);
      expect(state.internetProfileTargetId).toBe('int1');
      expect(screen.queryByText('24-Hour Connection Simulation Profile Templates (00:00 - 23:00)')).toBeNull();
    } finally {
      openSpy.mockRestore();
    }
  });

  it('reuses and focuses the existing detached window while updating the target node', async () => {
    useFlowStore.setState({
      isInternetProfileModalOpen: true,
      isInternetProfileModalDetached: true,
      internetProfileTargetId: 'old-target',
    });
    const openSpy = vi.spyOn(getBackendGateway(), 'openTrafficProfileWindow').mockResolvedValue(true);
    try {
      render(
        <InternetConfig
          selectedNode={selectedNode}
          performUpdate={performUpdate}
          toggleVisibility={toggleVisibility}
        />
      );

      await act(async () => {
        fireEvent.click(screen.getByText('Explore More'));
        await Promise.resolve();
      });

      expect(openSpy).toHaveBeenCalledTimes(1);
      const state = useFlowStore.getState();
      expect(state.isInternetProfileModalDetached).toBe(true);
      expect(state.isInternetProfileModalOpen).toBe(true);
      expect(state.internetProfileTargetId).toBe('int1');
      expect(screen.queryByText('24-Hour Connection Simulation Profile Templates (00:00 - 23:00)')).toBeNull();
    } finally {
      openSpy.mockRestore();
    }
  });

  it('falls back to the attached modal when the detached window fails to open', async () => {
    const openSpy = vi.spyOn(getBackendGateway(), 'openTrafficProfileWindow').mockResolvedValue(false);
    try {
      render(
        <InternetConfig
          selectedNode={selectedNode}
          performUpdate={performUpdate}
          toggleVisibility={toggleVisibility}
        />
      );

      await act(async () => {
        fireEvent.click(screen.getByText('Explore More'));
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(openSpy).toHaveBeenCalled();
      expect(useFlowStore.getState().isInternetProfileModalDetached).toBe(false);
      expect(screen.getByText('24-Hour Connection Simulation Profile Templates (00:00 - 23:00)')).toBeDefined();
    } finally {
      openSpy.mockRestore();
    }
  });

  it('handles traffic updates and slider min 1 and ruler ticks', () => {
    const defaultNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 100,
        displaySettings: { traffic: true }
      }
    };

    const { rerender } = render(
      <InternetConfig
        selectedNode={defaultNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    let range = screen.getByRole('slider') as HTMLInputElement;
    expect(range.min).toBe('1');
    expect(range.max).toBe('1000');
    expect(screen.getByText('250')).toBeDefined();
    expect(screen.getByText('500')).toBeDefined();
    expect(screen.getByText('750')).toBeDefined();

    // Rerender with higher traffic (2500 -> maxRange becomes 4000)
    rerender(
      <InternetConfig
        selectedNode={{ ...defaultNode, data: { ...defaultNode.data, traffic: 2500 } }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );
    range = screen.getByRole('slider') as HTMLInputElement;
    expect(range.max).toBe('4000');

    // Rerender with lower traffic (300 -> maxRange shrinks back to 1000)
    rerender(
      <InternetConfig
        selectedNode={{ ...defaultNode, data: { ...defaultNode.data, traffic: 300 } }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );
    range = screen.getByRole('slider') as HTMLInputElement;
    expect(range.max).toBe('1000');

    fireEvent.change(range, { target: { value: '500' } });
    expect(performUpdate).toHaveBeenCalledWith({ traffic: 500 });
  });

  it('handles clicking ruler tick buttons and editing numeric input with invalid or empty input fallback', () => {
    const defaultNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 100,
        displaySettings: { traffic: true }
      }
    };

    render(
      <InternetConfig
        selectedNode={defaultNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    // Click ruler tick 250
    const tick250 = screen.getByTestId('ruler-tick-250');
    fireEvent.click(tick250);
    expect(performUpdate).toHaveBeenCalledWith({ traffic: 250 });

    // Type value directly in numeric input
    const numInput = screen.getByTestId('traffic-numeric-input');
    fireEvent.change(numInput, { target: { value: '350' } });
    expect(performUpdate).toHaveBeenCalledWith({ traffic: 350 });

    // Empty input fallback
    fireEvent.change(numInput, { target: { value: '' } });
    expect(performUpdate).toHaveBeenCalledWith({ traffic: 1 });
  });

  it('displays ReadOnlyProfileChart with active traffic dot when connection profile is active during simulation and handles mouse hover', async () => {
    useFlowStore.setState({ isSimulating: true });

    const activeProfileNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 1000,
        currentHourIndex: 3,
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Custom Profile',
          hourly: { '00:00': 1500, '03:00': 2000, '12:00': 3000 }
        }
      }
    };

    const { container } = render(
      <InternetConfig
        selectedNode={activeProfileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.getByTestId('profile-chart-preview')).toBeDefined();
    expect(screen.getByText('Custom Profile')).toBeDefined();
    expect(screen.getByTestId('active-traffic-dot')).toBeDefined();
    expect(screen.getAllByText('03:00').length).toBeGreaterThan(0);
    expect(screen.getByText(/2[.,]000 req\/min/)).toBeDefined();
    expect(screen.queryByTestId('traffic-numeric-input')).toBeNull();

    const chartSvg = container.querySelector('svg[viewBox="0 0 240 80"]')!;
    vi.spyOn(chartSvg, 'getBoundingClientRect').mockReturnValue({
      width: 240,
      height: 80,
      top: 0,
      left: 0,
      bottom: 80,
      right: 240,
      x: 0,
      y: 0,
      toJSON: () => {}
    });

    const overlayRect = screen.getByTestId('readonly-chart-canvas-overlay');
    vi.spyOn(overlayRect, 'getBoundingClientRect').mockReturnValue({
      width: 224,
      height: 64,
      top: 8,
      left: 8,
      bottom: 72,
      right: 232,
      x: 8,
      y: 8,
      toJSON: () => {}
    });

    // Hover at x matching hour 3 (same hour) -> clientX = 37
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 37, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();

    // Hover at different hour (e.g. hour 0) -> clientX = 8
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 8, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();

    // Hover at different hour (e.g. hour 12) -> clientX = 124
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 124, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();

    // Click on chart to seek minute
    await act(async () => {
      fireEvent.click(overlayRect, { clientX: 50 });
    });
    expect(performUpdate).toHaveBeenCalledWith(expect.objectContaining({
      currentMinuteIndex: expect.any(Number),
      currentHourIndex: expect.any(Number),
    }));

    // Mouse leave
    await act(async () => {
      fireEvent.pointerLeave(overlayRect);
    });
    expect(screen.queryByTestId('hover-traffic-dot')).toBeNull();
  });

  it('renders ReadOnlyProfileChart Min stats when not simulating and not hovering', () => {
    useFlowStore.setState({ isSimulating: false });

    const activeProfileNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        currentMinuteIndex: 120,
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Static Profile',
          hourly: { '00:00': 100, '12:00': 500 }
        }
      }
    };

    render(
      <InternetConfig
        selectedNode={activeProfileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.getByText('Min:')).toBeDefined();
    expect(screen.getByText('100')).toBeDefined();
  });


  it('handles ReadOnlyProfileChart when isRed is true (error/disconnected status) and fallback daily traffic profile data', async () => {
    useFlowStore.setState({
      isSimulating: false,
      nodes: [{ id: 'int1', type: 'Internet', data: {} }],
      edges: [] // No outgoing edges -> isRed = true
    });

    const activeProfileDailyNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        // currentHourIndex is undefined -> safeHourIdx fallback to 0
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Daily Profile',
          // profile without hourly, using daily fallback
          daily: { '00:00': 500, '01:00': 1000 }
        }
      }
    };

    const { container } = render(
      <InternetConfig
        selectedNode={activeProfileDailyNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.getByText('Daily Profile')).toBeDefined();

    const chartSvg = container.querySelector('svg[viewBox="0 0 240 80"]')!;
    vi.spyOn(chartSvg, 'getBoundingClientRect').mockReturnValue({
      width: 240,
      height: 80,
      top: 0,
      left: 0,
      bottom: 80,
      right: 240,
      x: 0,
      y: 0,
      toJSON: () => {}
    });

    const overlayRect = screen.getByTestId('readonly-chart-canvas-overlay');
    vi.spyOn(overlayRect, 'getBoundingClientRect').mockReturnValue({
      width: 224,
      height: 64,
      top: 8,
      left: 8,
      bottom: 72,
      right: 232,
      x: 8,
      y: 8,
      toJSON: () => {}
    });

    // Hover at safeHourIdx (0) with isRed = true (clientX: 8)
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 8, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();

    // Hover at non-safeHourIdx with isRed = true (clientX: 200)
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 200, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();
  });

  it('handles profile with completely empty hourly and daily values', () => {
    const emptyProfileNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        connectionProfile: {
          name: 'Empty Profile'
          // no hourly, no daily
        }
      }
    };

    render(
      <InternetConfig
        selectedNode={emptyProfileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.getByText('Empty Profile')).toBeDefined();
  });

  it('handles large traffic values formatting and visibility toggles', () => {
    const largeNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 2000000,
        displaySettings: { traffic: true }
      }
    };

    const { rerender } = render(
      <InternetConfig
        selectedNode={largeNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.getByTestId('ruler-tick-2048000')).toBeDefined();

    const numInput = screen.getByTestId('traffic-numeric-input');
    fireEvent.change(numInput, { target: { value: '1' } });
    expect(performUpdate).toHaveBeenCalledWith({ traffic: 1 });

    const eyeButtons = screen.getAllByTitle('Show/Hide on Card');
    fireEvent.click(eyeButtons[0]);
    expect(toggleVisibility).toHaveBeenCalledWith('traffic');

    // Test decimal M (e.g. 1.5M) and decimal k (e.g. 2.5k) formatting
    rerender(
      <InternetConfig
        selectedNode={{ ...largeNode, data: { ...largeNode.data, traffic: 1500000 } }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    rerender(
      <InternetConfig
        selectedNode={{ ...largeNode, data: { ...largeNode.data, traffic: 2500 } }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    // Test maxRange > 10000 for slider step 50
    rerender(
      <InternetConfig
        selectedNode={{ ...largeNode, data: { ...largeNode.data, traffic: 50000 } }}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );
  });

  it('covers ReadOnlyProfileChart hover with isRed = false on non-current hour', async () => {
    useFlowStore.setState({ isSimulating: false });

    const greenProfileNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        currentMinuteIndex: 60, // 01:00
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Green Profile',
          hourly: { '00:00': 100, '01:00': 200, '02:00': 300 }
        }
      }
    };

    const { container } = render(
      <InternetConfig
        selectedNode={greenProfileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    const chartSvg = container.querySelector('svg[viewBox="0 0 240 80"]')!;
    vi.spyOn(chartSvg, 'getBoundingClientRect').mockReturnValue({
      width: 240,
      height: 80,
      top: 0,
      left: 0,
      bottom: 80,
      right: 240,
      x: 0,
      y: 0,
      toJSON: () => {}
    });

    const overlayRect = screen.getByTestId('readonly-chart-canvas-overlay');
    vi.spyOn(overlayRect, 'getBoundingClientRect').mockReturnValue({
      width: 224,
      height: 64,
      top: 8,
      left: 8,
      bottom: 72,
      right: 232,
      x: 8,
      y: 8,
      toJSON: () => {}
    });

    // Hover at hour 0 (different hour than 01:00) with isRed = false
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 8, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();

    // Hover at hour 1 (same hour as 01:00) with isRed = false to cover line 37 in getHoverDotClass
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 18, clientY: 10 });
      await flushAnimationFrame();
    });
    expect(screen.getByTestId('hover-traffic-dot')).toBeDefined();
  });

  it('covers getHoverDotClass line 37 when hover hour equals currentHourIndex with isRed = false', async () => {
    useFlowStore.setState({
      isSimulating: true,
      edges: [{ id: 'e1', source: 'int1', target: 'svc1' }] as any,
      nodes: [
        { id: 'svc1', type: 'Service', data: { label: 'my-svc', serviceType: 'NodePort', selector: 'web' } },
        { id: 'pod1', type: 'Pod', data: { label: 'web', status: 'ready' } }
      ] as any
    });

    const profileNode = {
      id: 'int1',
      type: 'Internet',
      data: {
        label: 'Internet',
        currentHourIndex: 0,
        currentMinuteIndex: 0,
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Hover Test Profile',
          hourly: { '00:00': 100, '01:00': 200 }
        }
      }
    };

    const { container } = render(
      <InternetConfig
        selectedNode={profileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    const chartSvg = container.querySelector('svg[viewBox="0 0 240 80"]')!;
    vi.spyOn(chartSvg, 'getBoundingClientRect').mockReturnValue({
      width: 240, height: 80, top: 0, left: 0, bottom: 80, right: 240, x: 0, y: 0, toJSON: () => {}
    });

    const overlayRect = screen.getByTestId('readonly-chart-canvas-overlay');
    vi.spyOn(overlayRect, 'getBoundingClientRect').mockReturnValue({
      width: 224, height: 64, top: 8, left: 8, bottom: 72, right: 232, x: 8, y: 8, toJSON: () => {}
    });

    // Hover at clientX = 8 (hour 0, matching currentHourIndex = 0) with isRed = false
    await act(async () => {
      fireEvent.pointerMove(overlayRect, { clientX: 8, clientY: 10 });
      await flushAnimationFrame();
    });
    const hoverDotGroup = screen.getByTestId('hover-traffic-dot');
    expect(hoverDotGroup).toBeDefined();
    const hoverCircle = hoverDotGroup.querySelector('circle');
    expect(hoverCircle?.getAttribute('class')).toContain('fill-emerald-400');
  });

  it('covers line 105 rect.width fallback to width and line 297 slider onChange fallback to 1', async () => {
    const profileNode = {
      id: 'int-cover',
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 100,
        currentHourIndex: 0,
        currentMinuteIndex: 0,
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Cover Profile',
          hourly: { '00:00': 100, '01:00': 200 }
        }
      }
    };

    const { rerender } = render(
      <InternetConfig
        selectedNode={profileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    // Line 105: chart overlay click with rect.width = 0 falls back to width
    const overlayRect = screen.getByTestId('readonly-chart-canvas-overlay');
    vi.spyOn(overlayRect, 'getBoundingClientRect').mockReturnValue({
      width: 0,
      height: 64,
      top: 8,
      left: 8,
      bottom: 72,
      right: 8,
      x: 8,
      y: 8,
      toJSON: () => {}
    });

    await act(async () => {
      fireEvent.click(overlayRect, { clientX: 20 });
    });
    expect(performUpdate).toHaveBeenCalledWith(expect.objectContaining({
      currentMinuteIndex: expect.any(Number),
    }));

    // Line 297: slider is rendered when connectionProfile is absent
    const manualNode = {
      id: 'int-manual',
      type: 'Internet',
      data: {
        label: 'Internet',
        traffic: 100,
        displaySettings: { traffic: true }
      }
    };

    rerender(
      <InternetConfig
        selectedNode={manualNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    // Slider onChange with empty value falls back to 1
    const slider = screen.getByRole('slider') as HTMLInputElement;
    performUpdate.mockClear();
    Object.defineProperty(slider, 'value', { get: () => '', configurable: true });
    fireEvent.change(slider);
    expect(performUpdate).toHaveBeenCalledWith({ traffic: 1 });
  });

  it('renders in light mode with active profile and displays all light mode styles', () => {
    useFlowStore.setState({ colorMode: 'light', isSimulating: false });
    const profileNode = {
      id: 'int-light',
      type: 'Internet',
      data: {
        label: 'Internet Light',
        traffic: 2000,
        connectionProfile: {
          name: 'E-Commerce Peak',
          points: [500, 1000, 1500, 2000],
        },
        displaySettings: { traffic: true },
      },
    };

    const { rerender } = render(
      <InternetConfig
        selectedNode={profileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    expect(screen.getByText('E-Commerce Peak')).toBeDefined();
    expect(screen.getByText(/Min:/)).toBeDefined();

    // Rerender during simulation to cover simulating light-mode badge styling
    useFlowStore.setState({ colorMode: 'light', isSimulating: true });
    rerender(
      <InternetConfig
        selectedNode={profileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );
    expect(screen.getByText('E-Commerce Peak')).toBeDefined();

    // Rerender without activeProfile in light mode to cover manual traffic light-mode slider & inputs
    const manualNode = {
      id: 'int-light-manual',
      type: 'Internet',
      data: {
        label: 'Internet Manual Light',
        traffic: 2000,
        displaySettings: { traffic: true },
      },
    };
    rerender(
      <InternetConfig
        selectedNode={manualNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );
    expect(screen.getByText('Requests / Duration')).toBeDefined();
    expect(screen.getByText('req/min')).toBeDefined();
  });

  it('maps chart clicks and keyboard seeking to the exact chart minute', async () => {
    const profileNode = {
      id: 'int-seek',
      type: 'Internet',
      data: {
        label: 'Internet Seek',
        currentHourIndex: 6,
        currentMinuteIndex: 360,
        displaySettings: { traffic: true },
        connectionProfile: {
          name: 'Seek Profile',
          hourly: { '00:00': 100, '01:00': 200 }
        }
      }
    };

    render(
      <InternetConfig
        selectedNode={profileNode}
        performUpdate={performUpdate}
        toggleVisibility={toggleVisibility}
      />
    );

    const overlayRect = screen.getByTestId('readonly-chart-canvas-overlay');
    vi.spyOn(overlayRect, 'getBoundingClientRect').mockReturnValue({
      width: 224,
      height: 64,
      top: 8,
      left: 8,
      bottom: 72,
      right: 232,
      x: 8,
      y: 8,
      toJSON: () => {}
    });

    await act(async () => {
      fireEvent.click(overlayRect, { clientX: 64 });
    });
    expect(performUpdate).toHaveBeenLastCalledWith(expect.objectContaining({
      currentMinuteIndex: 360,
      currentHourIndex: 6,
    }));

    await act(async () => {
      fireEvent.keyDown(overlayRect, { key: 'ArrowRight' });
    });
    expect(performUpdate).toHaveBeenLastCalledWith(expect.objectContaining({
      currentMinuteIndex: 375,
      currentHourIndex: 6,
    }));
  });

  it('broadcasts modal request when in detached right sidebar window mode', async () => {
    try {
      globalThis.history.pushState({}, '', '?mode=sidebar-right');
      const detachedNode = {
        id: 'int-detached',
        type: 'Internet',
        data: {
          label: 'Internet Detached',
          traffic: 1000,
          displaySettings: { traffic: true },
        },
      };

      render(
        <InternetConfig
          selectedNode={detachedNode}
          performUpdate={performUpdate}
          toggleVisibility={toggleVisibility}
        />
      );

      await act(async () => {
        fireEvent.click(screen.getByText('Explore More'));
      });

      // In detached mode, modal is broadcasted via channel, local modal does not open
      expect(screen.queryByText('24-Hour Connection Simulation Profile Templates (00:00 - 23:00)')).toBeNull();
    } finally {
      globalThis.history.pushState({}, '', '/');
    }
  });
});
