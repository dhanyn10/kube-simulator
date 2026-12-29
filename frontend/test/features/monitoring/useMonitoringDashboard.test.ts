import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMonitoringDashboardHandler } from '@/features/monitoring/useMonitoringDashboard';
import { useFlowStore } from '@/store';

describe('useMonitoringDashboardHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      isMonitoringOpen: true,
      isMonitoringDetached: false,
      simulationMetrics: {} as any,
      nodes: [
        { id: 'dep1', type: 'Deployment', data: {} } as any,
        { id: 'rs1', type: 'ReplicaSet', data: {} } as any,
        { id: 'pod1', type: 'Pod', parentId: undefined, data: {} } as any,
        { id: 'podChild', type: 'Pod', parentId: 'dep1', data: {} } as any,
        { id: 'svc1', type: 'Service', data: {} } as any,
      ],
      colorMode: 'dark',
    });
  });

  it('filters workload nodes and handles mouse drag events', () => {
    const { result } = renderHook(() => useMonitoringDashboardHandler());

    expect(result.current.workloads).toHaveLength(3);

    // Initial position is { x: 400, y: 100 }
    expect(result.current.position).toEqual({ x: 400, y: 100 });

    // Trigger mouse down
    act(() => {
      result.current.handleMouseDown({ clientX: 450, clientY: 150 } as any);
    });

    // Dispatch mousemove on document
    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 500, clientY: 200 }));
    });

    // Position updated
    expect(result.current.position).toEqual({ x: 450, y: 150 });

    // Mouse up stops dragging
    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup'));
    });

    // Subsequent mousemove should not update position
    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 600, clientY: 300 }));
    });

    expect(result.current.position).toEqual({ x: 450, y: 150 });
  });

  it('clamps drag position so the panel cannot leave the viewport', () => {
    const { result } = renderHook(() => useMonitoringDashboardHandler());

    act(() => {
      result.current.handleMouseDown({ clientX: 450, clientY: 150 } as any);
    });

    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 5000, clientY: 5000 }));
    });

    expect(result.current.position.x).toBe(globalThis.innerWidth - 420);
    expect(result.current.position.y).toBe(globalThis.innerHeight - 48);

    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: -5000, clientY: -5000 }));
    });

    expect(result.current.position).toEqual({ x: 0, y: 0 });

    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup'));
    });
  });

  it('falls back to panel width and zero height when viewport dimensions are undefined', () => {
    const originalInnerWidth = globalThis.innerWidth;
    const originalInnerHeight = globalThis.innerHeight;
    Object.defineProperty(globalThis, 'innerWidth', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'innerHeight', { value: undefined, configurable: true, writable: true });

    try {
      const { result } = renderHook(() => useMonitoringDashboardHandler());

      act(() => {
        result.current.handleMouseDown({ clientX: 450, clientY: 150 } as any);
      });
      act(() => {
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 450, clientY: 150 }));
      });

      expect(result.current.position).toEqual({ x: 0, y: 0 });

      act(() => {
        document.dispatchEvent(new MouseEvent('mouseup'));
      });
    } finally {
      Object.defineProperty(globalThis, 'innerWidth', {
        value: originalInnerWidth,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'innerHeight', {
        value: originalInnerHeight,
        configurable: true,
        writable: true,
      });
    }
  });

  it('covers handleMouseMove early return when listener is invoked while isDragging is false', () => {
    let capturedListener: any = null;
    const originalAdd = document.addEventListener.bind(document);
    const addSpy = vi.spyOn(document, 'addEventListener').mockImplementation((type: string, listener: any, options?: any) => {
      if (type === 'mousemove') {
        capturedListener = listener;
      }
      return originalAdd(type, listener, options);
    });

    const { result } = renderHook(() => useMonitoringDashboardHandler());

    act(() => {
      result.current.handleMouseDown({ clientX: 100, clientY: 100 } as any);
    });

    expect(capturedListener).toBeDefined();

    // End drag so isDraggingRef.current is set to false
    act(() => {
      document.dispatchEvent(new MouseEvent('mouseup'));
    });

    // Call capturedListener directly while isDraggingRef.current is false
    act(() => {
      capturedListener?.(new MouseEvent('mousemove', { clientX: 200, clientY: 200 }));
    });

    addSpy.mockRestore();
  });

  it('handles window detach opening new popup window', async () => {
    const openSpy = vi.spyOn(globalThis, 'open').mockImplementation(() => null);

    // Mock globalThis.screen dimensions if undefined
    Object.defineProperty(globalThis, 'screen', {
      value: { width: 1920, height: 1080 },
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useMonitoringDashboardHandler());

    await act(async () => {
      await result.current.handleDetach();
    });

    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('mode=monitoring'),
      'simulation-monitoring',
      expect.stringContaining('width=900,height=650')
    );
  });

  it('handles BroadcastChannel messages and Wails runtime event listeners', () => {
    let onMessageCallback: ((event: any) => void) | null = null;
    class MockBroadcastChannel {
      postMessage = vi.fn();
      set onmessage(cb: any) {
        onMessageCallback = cb;
      }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const runtimeEvents: Record<string, Function> = {};
    (globalThis as any).runtime = {
      EventsOn: (eventName: string, cb: Function) => {
        runtimeEvents[eventName] = cb;
      },
    };

    renderHook(() => useMonitoringDashboardHandler());

    // Trigger BroadcastChannel DETACHED_OPEN
    act(() => {
      onMessageCallback?.({ data: { type: 'DETACHED_OPEN' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(true);

    // Trigger BroadcastChannel DETACHED_CLOSED
    act(() => {
      onMessageCallback?.({ data: { type: 'DETACHED_CLOSED' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(false);

    // Trigger BroadcastChannel with unhandled message type
    act(() => {
      onMessageCallback?.({ data: { type: 'OTHER_EVENT' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(false);

    // Trigger runtime event handlers
    act(() => {
      runtimeEvents['detached-open']?.();
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(true);

    act(() => {
      runtimeEvents['detached-closed']?.();
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(false);

    delete (globalThis as any).runtime;
  });

  it('ignores mousemove when not dragging and handles broadcast channel when runtime is missing', () => {
    delete (globalThis as any).runtime;

    let onMessageCallback: ((event: any) => void) | null = null;
    class MockBroadcastChannel {
      postMessage = vi.fn();
      set onmessage(cb: any) {
        onMessageCallback = cb;
      }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const { result } = renderHook(() => useMonitoringDashboardHandler());

    // Dispatch mousemove on document without dragging
    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 999, clientY: 999 }));
    });
    expect(result.current.position).toEqual({ x: 400, y: 100 });

    // BroadcastChannel message when runtime is undefined
    act(() => {
      onMessageCallback?.({ data: { type: 'DETACHED_OPEN' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(true);

    // BroadcastChannel message with DETACHED_CLOSED when runtime is undefined
    act(() => {
      onMessageCallback?.({ data: { type: 'DETACHED_CLOSED' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(false);
  });

  it('handles runtime object present without EventsOn method and broadcast message with unknown type', () => {
    (globalThis as any).runtime = {}; // runtime exists, but EventsOn is undefined

    let onMessageCallback: ((event: any) => void) | null = null;
    class MockBroadcastChannel {
      postMessage = vi.fn();
      set onmessage(cb: any) {
        onMessageCallback = cb;
      }
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    renderHook(() => useMonitoringDashboardHandler());

    act(() => {
      onMessageCallback?.({ data: { type: 'UNKNOWN_EVENT_TYPE' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(false);

    act(() => {
      onMessageCallback?.({ data: { type: 'DETACHED_OPEN' } });
    });
    expect(useFlowStore.getState().isMonitoringDetached).toBe(true);

    delete (globalThis as any).runtime;
  });

  it('resets the monitor session when closing the inline dashboard', async () => {
    const { resetMetricHistoryRecorder } = await import('@/features/simulation/metricHistoryRecorder');
    const gw = (await import('@/gateway')).getBackendGateway();
    const clearSpy = vi.spyOn(gw, 'clearSimulationMetricHistory').mockResolvedValue(true);
    useFlowStore.setState({
      isMonitoringOpen: true,
      simulationMetrics: {
        dep1: [{ cpuPercent: 50, memoryPercent: 40 } as any],
      },
    });

    const { result } = renderHook(() => useMonitoringDashboardHandler());
    act(() => {
      result.current.handleClose();
    });

    expect(useFlowStore.getState().isMonitoringOpen).toBe(false);
    expect(useFlowStore.getState().simulationMetrics).toEqual({});
    expect(clearSpy).toHaveBeenCalledTimes(1);
    resetMetricHistoryRecorder();
  });

  it('computes clusterCpuAvg, clusterMemAvg, and isOverloaded based on simulationMetrics', () => {
    // Test case 1: simulationMetrics with CPU, memory, OOM, and throttling
    act(() => {
      useFlowStore.setState({
        simulationSpeed: 5,
        simulationMetrics: {
          dep1: [
            { timestamp: 1, cpuPercent: 50, memoryPercent: 40 },
            { timestamp: 2, cpuPercent: 70, memoryPercent: 60, isOOM: false, isThrottled: true },
          ],
          rs1: [
            { timestamp: 1, cpuPercent: 30, memoryPercent: 20 },
          ],
          pod1: [], // empty pts array
        } as any,
      });
    });

    const { result, rerender } = renderHook(() => useMonitoringDashboardHandler());

    // dep1 (70 cpu, 60 mem), rs1 (30 cpu, 20 mem), pod1 (empty pts) -> activeCount = 2
    // clusterCpuAvg = (70 + 30) / 2 = 50
    // clusterMemAvg = (60 + 20) / 2 = 40
    expect(result.current.clusterCpuAvg).toBe(50);
    expect(result.current.clusterMemAvg).toBe(40);
    expect(result.current.isOverloaded).toBe(true);
    expect(result.current.simulationSpeed).toBe(5);

    // Test case 2: OOM triggered on a workload and missing cpu/mem properties + undefined last element
    act(() => {
      useFlowStore.setState({
        simulationSpeed: 0 as any, // fallback to 1
        simulationMetrics: {
          dep1: [
            { timestamp: 1, cpuPercent: 0, memoryPercent: 0, isOOM: true },
          ],
          rs1: [
            // missing cpuPercent and memoryPercent (fallback to 0)
            { timestamp: 1 } as any,
          ],
          pod1: [undefined as any], // pts has length 1, but pts.at(-1) is undefined
        } as any,
      });
    });

    rerender();

    expect(result.current.clusterCpuAvg).toBe(0);
    expect(result.current.clusterMemAvg).toBe(0);
    expect(result.current.isOverloaded).toBe(true);
    expect(result.current.simulationSpeed).toBe(1);

    // Test case 3: empty simulationMetrics (activeCount === 0, not overloaded)
    act(() => {
      useFlowStore.setState({
        simulationMetrics: {},
      });
    });

    rerender();

    expect(result.current.clusterCpuAvg).toBe(0);
    expect(result.current.clusterMemAvg).toBe(0);
    expect(result.current.isOverloaded).toBe(false);
  });
});
