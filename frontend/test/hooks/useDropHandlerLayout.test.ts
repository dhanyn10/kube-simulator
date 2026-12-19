import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDropHandler } from '@/hooks/useDropHandler';
import { useFlowStore } from '@/store';

describe('useDropHandler layout geometry', () => {
  const mockScreenToFlowPosition = vi.fn((pos) => pos);

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [],
      addNode: vi.fn(),
      setHoveredDeploymentId: vi.fn(),
      draggingSidebarItem: null,
      hoveredDeploymentId: null,
    });
  });

  it('uses recursive absolute positions for deeply nested drop targets and computes relative drop position', () => {
    const outerNamespace = {
      id: 'ns-outer',
      type: 'Namespace',
      position: { x: 100, y: 100 },
      width: 600,
      height: 400,
      data: {},
    };
    const innerNamespace = {
      id: 'ns-inner',
      type: 'Namespace',
      parentId: 'ns-outer',
      position: { x: 50, y: 50 },
      width: 400,
      height: 300,
      data: {},
    };
    const deployment = {
      id: 'dep-1',
      type: 'Deployment',
      parentId: 'ns-inner',
      position: { x: 20, y: 20 },
      width: 320,
      height: 160,
      data: {},
    };

    const addNode = vi.fn();
    useFlowStore.setState({
      nodes: [outerNamespace, innerNamespace, deployment] as any,
      addNode,
    });

    const screenToFlow = vi.fn(() => ({ x: 250, y: 250 }));
    const { result } = renderHook(() => useDropHandler(screenToFlow));

    const event = {
      preventDefault: vi.fn(),
      dataTransfer: { getData: () => 'Pod' },
      clientX: 250,
      clientY: 250,
    } as any;

    act(() => {
      result.current.onDrop(event);
    });

    expect(addNode).toHaveBeenCalledWith('Pod', { x: -4, y: 34 }, 'dep-1');
  });

  it('uses measured dimensions when checking whether a drop point is inside a target', () => {
    const deployment = {
      id: 'dep-measured',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      measured: { width: 500, height: 400 },
      data: {},
    };
    const addNode = vi.fn();
    useFlowStore.setState({ nodes: [deployment] as any, addNode });

    const screenToFlow = vi.fn(() => ({ x: 400, y: 350 }));
    const { result } = renderHook(() => useDropHandler(screenToFlow));

    const event = {
      preventDefault: vi.fn(),
      dataTransfer: { getData: () => 'Pod' },
      clientX: 400,
      clientY: 350,
    } as any;

    act(() => {
      result.current.onDrop(event);
    });

    expect(addNode).toHaveBeenCalledWith('Pod', expect.any(Object), 'dep-measured');
  });

  it('prefers React Flow computed absolute positions over relative recursion', () => {
    const deployment = {
      id: 'dep-explicit',
      type: 'Deployment',
      position: { x: 20, y: 20 },
      internals: { positionAbsolute: { x: 500, y: 500 } },
      width: 320,
      height: 160,
      data: {},
    };
    const addNode = vi.fn();
    useFlowStore.setState({ nodes: [deployment] as any, addNode });

    const screenToFlow = vi.fn(() => ({ x: 550, y: 550 }));
    const { result } = renderHook(() => useDropHandler(screenToFlow));

    const event = {
      preventDefault: vi.fn(),
      dataTransfer: { getData: () => 'Pod' },
      clientX: 550,
      clientY: 550,
    } as any;

    act(() => {
      result.current.onDrop(event);
    });

    expect(addNode).toHaveBeenCalledWith('Pod', { x: -34, y: 4 }, 'dep-explicit');
  });

  it('uses type-based center offset for standalone drops', () => {
    const addNode = vi.fn();
    useFlowStore.setState({ addNode, nodes: [] });

    const screenToFlow = vi.fn(() => ({ x: 300, y: 300 }));
    const { result } = renderHook(() => useDropHandler(screenToFlow));

    const event = {
      preventDefault: vi.fn(),
      dataTransfer: { getData: () => 'Service' },
      clientX: 300,
      clientY: 300,
    } as any;

    act(() => {
      result.current.onDrop(event);
    });

    expect(addNode).toHaveBeenCalledWith('Service', { x: 210, y: 240 }, undefined);
  });
});
