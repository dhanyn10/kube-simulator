import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import App from '@/App';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';

// Mock manifest generation (canvas export)
vi.mock('@/features/manifest', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/manifest')>();
  return {
    ...actual,
    generateCanvasYaml: vi.fn().mockResolvedValue('mock yaml content'),
  };
});

let capturedEventsOnCallback: any = null;
vi.mock('@/wailsjs/runtime', () => ({
  EventsOn: vi.fn((event, callback) => {
    if (event === 'openAboutDialog') {
      capturedEventsOnCallback = callback;
    }
    return () => {};
  }),
}));

let capturedMiniMapNodeColor: any = null;
let capturedBackgroundColor: any = null;
const mockSetViewport = vi.fn();
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    useReactFlow: () => ({
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
      setCenter: vi.fn(),
      fitBounds: vi.fn(),
      getNodes: () => [],
      screenToFlowPosition: (p: any) => p,
      getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
      setViewport: mockSetViewport,
    }),
    ReactFlow: ({ children, onNodeClick, onPaneClick, onEdgeClick, onNodeContextMenu, onPaneContextMenu }: any) => (
      <div data-testid="mock-flow">
        <div data-testid="pane" onClick={onPaneClick} onContextMenu={onPaneContextMenu} />
        <div data-testid="node-n1"
             onClick={(e) => onNodeClick(e, { id: 'n1', type: 'Pod', data: { label: 'pod-1' } })}
             onContextMenu={(e) => onNodeContextMenu(e, { id: 'n1', type: 'Pod', data: { label: 'pod-1' } })}
        />
        <div data-testid="edge-e1" onClick={(e) => onEdgeClick(e, { id: 'e1', source: 'n1', target: 'n2' })} />
        {children}
      </div>
    ),
    Panel: ({ children }: any) => <div>{children}</div>,
    MiniMap: ({ nodeColor }: any) => {
      capturedMiniMapNodeColor = nodeColor;
      return <div>MiniMap</div>;
    },
    Background: ({ color }: any) => {
      capturedBackgroundColor = color;
      return <div data-testid="background-mock" data-color={color}>Background</div>;
    },
    ReactFlowProvider: ({ children }: any) => <div>{children}</div>,
  };
});

let capturedKeyboardOptions: any = null;
vi.mock('@/hooks/useKeyboardShortcuts', () => ({
  useKeyboardShortcuts: vi.fn((options) => {
    capturedKeyboardOptions = options;
  }),
}));

vi.mock('@/wailsjs/go/main/App.js', () => ({
  GetSystemResources: vi.fn().mockResolvedValue({ cpuCores: 4, totalMemoryGB: 16 }),
}));

// Mock ResizeObserver
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe('App Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedEventsOnCallback = null;
    capturedMiniMapNodeColor = null;

    useFlowStore.setState({
      nodes: [],
      edges: [],
      colorMode: 'dark',
      isTerminalOpen: false,
      isTerminalDetached: false,
      isAutofocusEnabled: false,
      canvasBgColor: 'default',
      canvasBgVariant: 'lines',
      canvasBgOpacity: 0.8,
      systemResources: { cpuCores: 8, totalMemoryGB: 32, freeMemoryGB: 16, cpuUsage: 10 },
      roleModalTargetNode: null,
    });

    (globalThis as any).go = {
      main: {
        App: {
          GetSetting: vi.fn().mockImplementation((key: string) => {
            if (key === 'globalEdgeColor') return Promise.resolve('#ff0000');
            if (key === 'globalEdgeErrorColor') return Promise.resolve('#00ff00');
            return Promise.resolve('');
          }),
          GetSystemResources: vi.fn().mockResolvedValue({ cpuCores: 4 }),
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '1.0.0' }),
          CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: false }),
        },
      },
    };
  });

  it('renders without crashing and initializes settings and system resources', async () => {
    await act(async () => {
      render(<App />);
    });

    expect(screen.getByText('File')).toBeDefined();
    expect((globalThis as any).go.main.App.GetSetting).toHaveBeenCalledWith('globalEdgeColor');
  });

  it('renders monitoring mode if URL param is set', async () => {
    const originalLocation = window.location;
    try {
      // @ts-ignore
      delete window.location;
      window.location = ({ ...originalLocation, search: '?mode=monitoring' } as any);

      await act(async () => {
        render(<App />);
      });

      expect(await screen.findByText('System Monitor')).toBeDefined();
    } finally {
      window.location = (originalLocation as any);
    }
  });

  it('handles pane context menu and node clicks/context menu', async () => {
    const node = { id: 'n1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'pod-1' } };
    useFlowStore.setState({
      nodes: [node],
      isAutofocusEnabled: true,
    });

    await act(async () => {
      render(<App />);
    });

    const nodeElement = screen.getByTestId('node-n1');

    await act(async () => {
      fireEvent.click(nodeElement);
    });

    fireEvent.contextMenu(nodeElement);
    expect(screen.getByText('Delete')).toBeDefined();

    // Test pane context menu
    fireEvent.contextMenu(screen.getByTestId('pane'));
    expect(screen.getByText('Delete')).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByText('Delete'));
    });

    await waitFor(() => {
      expect(screen.queryByText('Delete')).toBeNull();
    });
  });

  it('deletes the active card when the Delete key is pressed on the canvas', async () => {
    useFlowStore.setState({
      nodes: [{ id: 'n1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'pod-1' } }],
      configuringNodeId: null,
    });

    await act(async () => {
      render(<App />);
    });

    const nodeElement = screen.getByTestId('node-n1');

    await act(async () => {
      fireEvent.click(nodeElement);
    });

    expect(useFlowStore.getState().configuringNodeId).toBe('n1');
    expect(useFlowStore.getState().nodes).toHaveLength(1);

    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });

    expect(useFlowStore.getState().nodes).toHaveLength(0);
  });

  it('handles edge clicks with autofocus', async () => {
    const nodes = [
      { id: 'n1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'n1' } },
      { id: 'n2', type: 'Service', position: { x: 200, y: 0 }, data: { label: 'n2' } }
    ];
    const edges = [{ id: 'e1', source: 'n1', target: 'n2', type: 'custom', data: {} }];
    useFlowStore.setState({ nodes, edges, isRightSidebarVisible: false, isAutofocusEnabled: true });

    await act(async () => {
      render(<App />);
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('edge-e1'));
    });

    expect(useFlowStore.getState().isRightSidebarVisible).toBe(true);
    expect(useFlowStore.getState().configuringEdgeId).toBe('e1');
  });

  it('handles zoom, fit view, and autofocus control panel buttons', async () => {
    await act(async () => {
      render(<App />);
    });

    const zoomInBtn = screen.getByTitle('Zoom In');
    const zoomOutBtn = screen.getByTitle('Zoom Out');
    const fitViewBtn = screen.getByTitle('Fit View');
    const autofocusBtn = screen.getByTitle('Enable Autofocus');

    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomOutBtn);
    fireEvent.click(fitViewBtn);
    fireEvent.click(autofocusBtn);

    expect(useFlowStore.getState().isAutofocusEnabled).toBe(true);
  });

  it('handles openAboutDialog Wails event listener', async () => {
    await act(async () => {
      render(<App />);
    });

    expect(capturedEventsOnCallback).not.toBeNull();

    await act(async () => {
      capturedEventsOnCallback();
    });

    expect(await screen.findByText('Kube Simulator')).toBeInTheDocument();
  });

  it('handles role save callback from RoleModal and opens settings in right sidebar', async () => {
    const targetNode = { id: 'n1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'my-dep', roles: [] } };
    useFlowStore.setState({
      nodes: [targetNode],
      roleModalTargetNode: { id: 'n1', label: 'my-dep' },
      isRightSidebarVisible: false,
    });

    await act(async () => {
      render(<App />);
    });

    expect(screen.getByText('Attach RBAC Role & RoleBinding')).toBeInTheDocument();

    const saveRoleBtn = screen.getByText('Attach Role');
    await act(async () => {
      fireEvent.click(saveRoleBtn);
    });

    expect(useFlowStore.getState().roleModalTargetNode).toBeNull();
    expect(useFlowStore.getState().configuringNodeId).toBe('n1');
    expect(useFlowStore.getState().isRightSidebarVisible).toBe(true);
    expect(useFlowStore.getState().isHistoryViewOpen).toBe(false);
  });

  it('passes correct background marker color in dark and light mode', async () => {
    const { rerender } = render(<App />);

    expect(capturedBackgroundColor).toBe('#334155');

    useFlowStore.setState({ colorMode: 'light' });
    await act(async () => {
      rerender(<App />);
    });

    expect(capturedBackgroundColor).toBe('#94A3B8');
  });

  it('tests MiniMap nodeColor helper function for various node types in dark and light modes', async () => {
    const { rerender } = render(<App />);

    expect(capturedMiniMapNodeColor).not.toBeNull();

    expect(capturedMiniMapNodeColor({ type: 'Deployment' })).toBe('#8b5cf6');
    expect(capturedMiniMapNodeColor({ type: 'Pod' })).toBe('#22d3ee');
    expect(capturedMiniMapNodeColor({ type: 'Service' })).toBe('#f59e0b');
    expect(capturedMiniMapNodeColor({ type: 'Namespace' })).toBe('#475569');

    useFlowStore.setState({ colorMode: 'light' });
    await act(async () => {
      rerender(<App />);
    });

    expect(capturedMiniMapNodeColor({ type: 'Namespace' })).toBe('#94A3B8');
  });

  it('handles keyboard shortcut callbacks', async () => {
    const groupSpy = vi.spyOn(useFlowStore.getState(), 'groupNodes');
    const ungroupSpy = vi.spyOn(useFlowStore.getState(), 'ungroupNodes');

    useFlowStore.setState({
      nodes: [
        { id: 'n1', selected: true, type: 'Pod', data: {} } as any,
        { id: 'n2', selected: true, type: 'Pod', data: {} } as any
      ]
    });

    await act(async () => {
      render(<App />);
    });

    expect(capturedKeyboardOptions).not.toBeNull();

    capturedKeyboardOptions.onGroup();
    expect(groupSpy).toHaveBeenCalledWith(['n1', 'n2']);

    capturedKeyboardOptions.onUngroup();
    expect(ungroupSpy).toHaveBeenCalledWith(['n1', 'n2']);
  });

  it('pans canvas on WASD key presses when active', async () => {
    mockSetViewport.mockClear();
    await act(async () => {
      render(<App />);
    });

    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true }));
    expect(mockSetViewport).toHaveBeenCalled();
    const lastCallW = mockSetViewport.mock.calls[mockSetViewport.mock.calls.length - 1][0];
    expect(lastCallW.y).toBeGreaterThan(0);
    globalThis.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', bubbles: true }));

    mockSetViewport.mockClear();
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }));
    expect(mockSetViewport).toHaveBeenCalled();
    const lastCallS = mockSetViewport.mock.calls[mockSetViewport.mock.calls.length - 1][0];
    expect(lastCallS.y).toBeLessThan(0);
    globalThis.dispatchEvent(new KeyboardEvent('keyup', { key: 's', bubbles: true }));

    mockSetViewport.mockClear();
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(mockSetViewport).toHaveBeenCalled();
    const lastCallA = mockSetViewport.mock.calls[mockSetViewport.mock.calls.length - 1][0];
    expect(lastCallA.x).toBeGreaterThan(0);
    globalThis.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', bubbles: true }));

    mockSetViewport.mockClear();
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
    expect(mockSetViewport).toHaveBeenCalled();
    const lastCallD = mockSetViewport.mock.calls[mockSetViewport.mock.calls.length - 1][0];
    expect(lastCallD.x).toBeLessThan(0);
    globalThis.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
  });

  it('handles closing attachment modals and global context menu in App', async () => {
    const targetNode = { id: 'n1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'my-dep' } };

    // 1. ConfigMapModal close
    useFlowStore.setState({
      nodes: [targetNode],
      configMapModalTargetNode: { id: 'n1', label: 'my-dep' },
    });
    let rerenderFn: any;
    await act(async () => {
      const res = render(<App />);
      rerenderFn = res.rerender;
    });
    expect(useFlowStore.getState().configMapModalTargetNode).not.toBeNull();
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
    expect(useFlowStore.getState().configMapModalTargetNode).toBeNull();

    // 2. SecretModal close
    useFlowStore.setState({
      secretModalTargetNode: { id: 'n1', label: 'my-dep' },
    });
    await act(async () => {
      rerenderFn(<App />);
    });
    expect(useFlowStore.getState().secretModalTargetNode).not.toBeNull();
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
    expect(useFlowStore.getState().secretModalTargetNode).toBeNull();

    // 3. HPAModal close
    useFlowStore.setState({
      hpaModalTargetNode: { id: 'n1', label: 'my-dep' },
    });
    await act(async () => {
      rerenderFn(<App />);
    });
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
    expect(useFlowStore.getState().hpaModalTargetNode).toBeNull();

    // 3b. VPAModal close
    useFlowStore.setState({
      vpaModalTargetNode: { id: 'n1', label: 'my-dep' },
    });
    await act(async () => {
      rerenderFn(<App />);
    });
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
    expect(useFlowStore.getState().vpaModalTargetNode).toBeNull();

    // 4. ResourceLimitModal close
    useFlowStore.setState({
      resourceLimitModalTargetNode: { id: 'n1', label: 'my-dep' },
    });
    await act(async () => {
      rerenderFn(<App />);
    });
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
    expect(useFlowStore.getState().resourceLimitModalTargetNode).toBeNull();

    // 5. AttachedResourceOverviewModal close
    useFlowStore.setState({
      activeOverviewModal: 'configmaps',
    });
    await act(async () => {
      rerenderFn(<App />);
    });
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
    expect(useFlowStore.getState().activeOverviewModal).toBeNull();

    // 6. Global default context menu
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent('contextmenu', { clientX: 100, clientY: 150, bubbles: true }));
    });
    const closeMenuBtn = screen.getByTestId('global-close');
    await act(async () => {
      fireEvent.click(closeMenuBtn);
    });
  });

  it('renders detached left and right sidebars if URL params are set', async () => {
    const originalLocation = window.location;
    try {
      // 1. Detached left sidebar
      // @ts-ignore
      delete window.location;
      window.location = ({ ...originalLocation, search: '?mode=sidebar-left' } as any);

      let unmountFn: any;
      await act(async () => {
        const res = render(<App />);
        unmountFn = res.unmount;
      });
      expect(screen.getByText('Components Palette')).toBeInTheDocument();
      unmountFn();

      // 2. Detached right sidebar
      window.location = ({ ...originalLocation, search: '?mode=sidebar-right' } as any);
      await act(async () => {
        const res = render(<App />);
        unmountFn = res.unmount;
      });
      expect(screen.getByText('Configuration & Inspector')).toBeInTheDocument();
      unmountFn();

      // 3. Detached terminal
      window.location = ({ ...originalLocation, search: '?mode=terminal' } as any);
      await act(async () => {
        const res = render(<App />);
        unmountFn = res.unmount;
      });
      expect(screen.getByText('Kube Terminal')).toBeInTheDocument();
      expect(screen.getByTestId('terminal-container')).toBeInTheDocument();
      unmountFn();
    } finally {
      window.location = (originalLocation as any);
    }
  });

  it('tests canvas background variants for cross and dots styles', async () => {
    useFlowStore.setState({ canvasBgVariant: 'cross' });
    const { rerender } = render(<App />);
    expect(screen.getByTestId('background-mock')).toBeInTheDocument();

    useFlowStore.setState({ canvasBgVariant: 'dots' });
    await act(async () => {
      rerender(<App />);
    });
    expect(screen.getByTestId('background-mock')).toBeInTheDocument();
  });

  it('does not delete nodes when Delete key is pressed inside input, textarea, select, contentEditable, or modal-overlay', async () => {
    const node = { id: 'n1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'pod-1' } };
    useFlowStore.setState({
      nodes: [node],
      configuringNodeId: 'n1',
    });

    await act(async () => {
      render(<App />);
    });

    // 1. Non-Delete key (e.g. Enter)
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);

    // 2. Focused inside an input
    const inputEl = document.createElement('input');
    document.body.appendChild(inputEl);
    inputEl.focus();
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);
    document.body.removeChild(inputEl);

    // 3. Focused inside a textarea
    const textareaEl = document.createElement('textarea');
    document.body.appendChild(textareaEl);
    textareaEl.focus();
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);
    document.body.removeChild(textareaEl);

    // 4. Focused inside a select
    const selectEl = document.createElement('select');
    document.body.appendChild(selectEl);
    selectEl.focus();
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);
    document.body.removeChild(selectEl);

    // 5. Focused inside a contentEditable element
    const divEl = document.createElement('div');
    divEl.tabIndex = 0;
    divEl.contentEditable = 'true';
    Object.defineProperty(divEl, 'isContentEditable', { value: true, configurable: true });
    document.body.appendChild(divEl);
    const activeElSpy = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(divEl);
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);
    activeElSpy.mockRestore();
    document.body.removeChild(divEl);

    // 6. Focused inside a modal-overlay
    const overlayEl = document.createElement('div');
    overlayEl.className = 'modal-overlay';
    const btnInModal = document.createElement('button');
    overlayEl.appendChild(btnInModal);
    document.body.appendChild(overlayEl);
    btnInModal.focus();
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);
    document.body.removeChild(overlayEl);

    // 7. configuringNodeId does not match any existing node
    useFlowStore.setState({ configuringNodeId: 'non-existent-id' });
    await act(async () => {
      globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(useFlowStore.getState().nodes).toHaveLength(1);
  });

  it('handles save with active project updating successfully or falling back to SaveModal', async () => {
    const updateProjectSpy = vi.spyOn(getBackendGateway(), 'updateProject');
    const addLogSpy = vi.spyOn(useFlowStore.getState(), 'addLog');

    useFlowStore.setState({
      currentProject: { id: 42, name: 'Prod Project' } as any,
      nodes: [{ id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: {} }],
      edges: [],
    });

    await act(async () => {
      render(<App />);
    });

    // 1. Success path: updateProject returns true
    updateProjectSpy.mockResolvedValue(true);
    await act(async () => {
      capturedKeyboardOptions.onSave();
    });

    expect(updateProjectSpy).toHaveBeenCalledWith(42, expect.any(String));
    expect(addLogSpy).toHaveBeenCalledWith('info', expect.stringContaining('Prod Project'), 'System');
    expect(screen.queryByText('Save Architecture & Recent Files')).not.toBeInTheDocument();

    // 2. Failure path: updateProject returns false -> opens SaveModal
    updateProjectSpy.mockResolvedValue(false);
    await act(async () => {
      capturedKeyboardOptions.onSave();
    });
    expect(await screen.findByText('Save Architecture & Recent Files')).toBeInTheDocument();
  });

  it('handles save when currentProject is null or has id -1 by opening SaveModal', async () => {
    useFlowStore.setState({
      currentProject: null,
      nodes: [],
      edges: [],
    });

    await act(async () => {
      render(<App />);
    });

    await act(async () => {
      capturedKeyboardOptions.onSave();
    });

    expect(await screen.findByText('Save Architecture & Recent Files')).toBeInTheDocument();
  });

  it('handles new architecture with confirm prompt true, false, and empty canvas', async () => {
    const setNodesSpy = vi.spyOn(useFlowStore.getState(), 'setNodes');
    const setEdgesSpy = vi.spyOn(useFlowStore.getState(), 'setEdges');

    // 1. Canvas has nodes and confirm returns false
    useFlowStore.setState({
      nodes: [{ id: 'n1', type: 'Pod', position: { x: 0, y: 0 }, data: {} }],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' } as any],
    });

    const confirmSpy = vi.spyOn(globalThis, 'confirm');
    confirmSpy.mockReturnValue(false);

    await act(async () => {
      render(<App />);
    });

    // Open File dropdown and click New Architecture
    await act(async () => {
      fireEvent.click(screen.getByText('File'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('New Architecture'));
    });

    expect(confirmSpy).toHaveBeenCalled();
    expect(setNodesSpy).not.toHaveBeenCalled();

    // 2. Canvas has nodes and confirm returns true
    confirmSpy.mockReturnValue(true);
    await act(async () => {
      fireEvent.click(screen.getByText('File'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('New Architecture'));
    });

    expect(setNodesSpy).toHaveBeenCalledWith([]);
    expect(setEdgesSpy).toHaveBeenCalledWith([]);

    // 3. Canvas is empty -> no confirm prompt
    useFlowStore.setState({ nodes: [], edges: [] });
    confirmSpy.mockClear();
    setNodesSpy.mockClear();

    await act(async () => {
      fireEvent.click(screen.getByText('File'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('New Architecture'));
    });

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(setNodesSpy).toHaveBeenCalledWith([]);
  });

  it('handles keyboard shortcut grouping edge cases (single selected, zero selected)', async () => {
    const groupSpy = vi.spyOn(useFlowStore.getState(), 'groupNodes');
    const ungroupSpy = vi.spyOn(useFlowStore.getState(), 'ungroupNodes');

    // 1 selected: onGroup does not call groupNodes
    useFlowStore.setState({
      nodes: [{ id: 'n1', selected: true, type: 'Pod', data: {} } as any],
    });

    let unmountFn: any;
    await act(async () => {
      const res = render(<App />);
      unmountFn = res.unmount;
    });

    capturedKeyboardOptions.onGroup();
    expect(groupSpy).not.toHaveBeenCalled();
    unmountFn();

    // 0 selected: onUngroup does not call ungroupNodes
    useFlowStore.setState({
      nodes: [{ id: 'n1', selected: false, type: 'Pod', data: {} } as any],
    });
    await act(async () => {
      const res = render(<App />);
      unmountFn = res.unmount;
    });

    capturedKeyboardOptions.onUngroup();
    expect(ungroupSpy).not.toHaveBeenCalled();
    unmountFn();
  });

  it('handles InternetProfileModal close and performUpdate callbacks in App', async () => {
    const updateNodeDataSpy = vi.spyOn(useFlowStore.getState(), 'updateNodeData');

    useFlowStore.setState({
      isInternetProfileModalOpen: true,
      internetProfileTargetId: 'net-target-1',
      nodes: [{ id: 'net-target-1', type: 'Internet', data: { label: 'Internet-1' } } as any],
    });

    await act(async () => {
      render(<App />);
    });

    expect(screen.getByText('Select Connection Simulation Profile')).toBeInTheDocument();

    // Trigger performUpdate via store action
    useFlowStore.getState().updateNodeData('net-target-1', { customRate: 500 });
    expect(updateNodeDataSpy).toHaveBeenCalledWith('net-target-1', { customRate: 500 });

    // Close modal
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    expect(useFlowStore.getState().isInternetProfileModalOpen).toBe(false);
    expect(useFlowStore.getState().internetProfileTargetId).toBeNull();
  });

  it('handles ResourceManager modal close callback in App', async () => {
    useFlowStore.setState({
      isResourceManagerOpen: true,
      resourceManagerTargetImage: 'nginx:alpine',
    });

    await act(async () => {
      render(<App />);
    });

    expect(screen.getByText('Resource Manager')).toBeInTheDocument();

    // Press Escape to close
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    expect(useFlowStore.getState().isResourceManagerOpen).toBe(false);
  });

  it('handles sidebars visibility when detached or hidden', async () => {
    useFlowStore.setState({
      isSidebarVisible: true,
      isSidebarDetached: true, // detached -> hidden from main window
      isRightSidebarVisible: true,
      isRightSidebarDetached: true, // detached -> hidden from main window
    });

    await act(async () => {
      render(<App />);
    });

    expect(screen.queryByText('Components Palette')).not.toBeInTheDocument();
  });

  it('hides the canvas terminal panel when the terminal is detached', async () => {
    useFlowStore.setState({ isTerminalOpen: true, isTerminalDetached: true });

    await act(async () => {
      render(<App />);
    });

    expect(screen.queryByTestId('terminal-container')).not.toBeInTheDocument();
  });

  it('handles MenuBar items opening modals: Scenarios, About, Settings, and Save As', async () => {
    await act(async () => {
      render(<App />);
    });

    // 1. File -> Save As...
    await act(async () => {
      fireEvent.click(screen.getByText('File'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Save As...'));
    });
    expect(await screen.findByText('Save Architecture & Recent Files')).toBeInTheDocument();

    // Close Save modal
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    // 1b. File -> Open Project... opens the same save/projects modal
    await act(async () => {
      fireEvent.click(screen.getByText('File'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Open Project...'));
    });
    expect(await screen.findByText('Save Architecture & Recent Files')).toBeInTheDocument();

    // Close Save modal
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    // 2. Resource -> Scenarios
    await act(async () => {
      fireEvent.click(screen.getByText('Resource'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Scenarios'));
    });
    expect(await screen.findByText('Learning Scenarios')).toBeInTheDocument();

    // Close Scenarios modal
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    // 3. Settings -> Canvas opens Application Settings on Canvas tab
    await act(async () => {
      fireEvent.click(screen.getByText('Settings'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Canvas'));
    });
    expect(await screen.findByText('Application Settings')).toBeInTheDocument();
    expect(screen.getByText('Canvas Customization')).toBeInTheDocument();

    // Close Settings modal
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    // 3b. Settings -> Utilities opens Application Settings on Utilities tab
    await act(async () => {
      fireEvent.click(screen.getByText('Settings'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Utilities'));
    });
    expect(await screen.findByText('Application Settings')).toBeInTheDocument();
    expect(screen.getByText('Canvas Button Options')).toBeInTheDocument();

    // Close Settings modal
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });

    // 4. Help -> About
    await act(async () => {
      fireEvent.click(screen.getByText('Help'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('About'));
    });
    expect(await screen.findByText('Kube Simulator')).toBeInTheDocument();

    // Close About dialog
    await act(async () => {
      fireEvent.keyDown(globalThis, { key: 'Escape' });
    });
  });
});
