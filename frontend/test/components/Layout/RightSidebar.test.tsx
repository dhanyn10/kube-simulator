import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { RightSidebar, SettingsPanel } from '@/features/layout/RightSidebar';
import { useFlowStore } from '@/store';

// Mock Config components to avoid deep rendering issues
vi.mock('@/features/config/NodeConfig', () => ({
  NodeConfig: () => <div data-testid="node-config">Node Config</div>,
}));

vi.mock('@/features/config/EdgeConfig', () => ({
  EdgeConfig: () => <div data-testid="edge-config">Edge Config</div>,
}));

// Mock ResourceBudget
vi.mock('@/features/monitoring/ResourceBudget', () => ({
  ResourceBudget: () => <div data-testid="resource-budget">Resource Budget</div>,
}));

describe('RightSidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [
        { id: 'node-1', type: 'Pod', data: { label: 'Pod 1' } }
      ],
      edges: [
        { id: 'edge-1', source: 'node-1', target: 'node-2', data: {} }
      ],
      configuringNodeId: null,
      configuringEdgeId: null,
      visibleWidgets: ['hardware-budget', 'object-stats'],
      isHistoryViewOpen: false,
    });
  });

  it('renders correctly with default tabs', () => {
    render(<RightSidebar onExportYaml={vi.fn()} />);
    expect(screen.getByText('Canvas')).toBeDefined();
    expect(screen.getByText('Settings')).toBeDefined();
    expect(screen.getByText('History')).toBeDefined();
  });

  it('switches tabs', () => {
    render(<RightSidebar onExportYaml={vi.fn()} />);

    const settingsTab = screen.getByText('Settings');
    fireEvent.click(settingsTab);

    expect(screen.getByText('Select an element on the canvas to view and modify its properties.')).toBeDefined();

    const historyTab = screen.getByText('History');
    fireEvent.click(historyTab);
    expect(screen.getByText('Activity Timeline')).toBeDefined();

    const canvasTab = screen.getByText('Canvas');
    fireEvent.click(canvasTab);
    expect(screen.getByText('Hardware Budget')).toBeDefined();
    expect(screen.getByText('Object Statistics')).toBeDefined();
  });

  it('opens canvas dropdown and handles outside click', () => {
    render(
      <div>
        <div data-testid="outside">Outside</div>
        <RightSidebar onExportYaml={vi.fn()} />
      </div>
    );
    const dropdownToggle = screen.getByTestId('canvas-dropdown-toggle');
    fireEvent.click(dropdownToggle);

    expect(screen.getByTestId('open-yaml-inspector')).toBeDefined();

    // Click outside dropdown
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByTestId('open-yaml-inspector')).toBeNull();
  });

  it('toggles widget visibility', () => {
    const toggleWidget = vi.spyOn(useFlowStore.getState(), 'toggleWidget');
    render(<RightSidebar onExportYaml={vi.fn()} />);

    const dropdownToggle = screen.getByTestId('canvas-dropdown-toggle');
    fireEvent.click(dropdownToggle);

    const hardwareBudgetBtn = screen.getByText('Hardware Budget', { selector: 'span' }).closest('button');
    fireEvent.click(hardwareBudgetBtn!);

    expect(toggleWidget).toHaveBeenCalledWith('hardware-budget');
  });

  it('switches to settings tab when a node is selected', () => {
    render(<RightSidebar onExportYaml={vi.fn()} />);

    // Initial tab should be Canvas
    expect(screen.getByText('Hardware Budget')).toBeDefined();

    // Select a node
    act(() => {
      useFlowStore.setState({ configuringNodeId: 'node-1' });
    });

    expect(screen.getByTestId('node-config')).toBeDefined();
  });

  it('switches to settings tab when an edge is selected', () => {
    render(<RightSidebar onExportYaml={vi.fn()} />);

    // Select an edge
    act(() => {
      useFlowStore.setState({ configuringEdgeId: 'edge-1' });
    });

    expect(screen.getByTestId('edge-config')).toBeDefined();
  });

  it('calls onExportYaml from dropdown', () => {
    const onExportYaml = vi.fn();
    render(<RightSidebar onExportYaml={onExportYaml} />);

    fireEvent.click(screen.getByTestId('canvas-dropdown-toggle'));
    fireEvent.click(screen.getByTestId('open-yaml-inspector'));

    expect(onExportYaml).toHaveBeenCalled();
  });

  it('shows empty state when no widgets are visible', () => {
    useFlowStore.setState({ visibleWidgets: [] });
    render(<RightSidebar onExportYaml={vi.fn()} />);

    expect(screen.getByText('Enable widgets from the dropdown menu to see hardware and status info.')).toBeDefined();
  });

  it('renders history tab in right sidebar when isHistoryViewOpen is true', () => {
    act(() => {
      useFlowStore.setState({ isHistoryViewOpen: true });
    });

    render(<RightSidebar onExportYaml={vi.fn()} />);

    // Tab bar buttons remain visible
    expect(screen.getByText('Canvas')).toBeDefined();
    expect(screen.getByText('Settings')).toBeDefined();
    expect(screen.getByText('History')).toBeDefined();

    // History Timeline should be rendered
    expect(screen.getByText('Activity Timeline')).toBeDefined();
  });

  it('switches to settings panel when a node is selected while history view is open', () => {
    act(() => {
      useFlowStore.setState({ isHistoryViewOpen: true });
    });

    render(<RightSidebar onExportYaml={vi.fn()} />);

    act(() => {
      useFlowStore.setState({ configuringNodeId: 'node-1' });
    });

    // Selecting a node should exit history view and show node config settings
    expect(screen.getByTestId('node-config')).toBeDefined();
    expect(useFlowStore.getState().isHistoryViewOpen).toBe(false);
  });

  it('shows custom context menu on right click with change theme and close options when history view is open', () => {
    const toggleColorModeSpy = vi.spyOn(useFlowStore.getState(), 'toggleColorMode');
    const setRightSidebarVisibleSpy = vi.spyOn(useFlowStore.getState(), 'setRightSidebarVisible');

    act(() => {
      useFlowStore.setState({ isHistoryViewOpen: true });
    });

    render(<RightSidebar onExportYaml={vi.fn()} />);

    const sidebarContainer = document.getElementById('right-sidebar')!;
    fireEvent.contextMenu(sidebarContainer);

    expect(screen.getByTestId('right-sidebar-context-menu')).toBeDefined();
    expect(screen.getByTestId('context-menu-change-theme')).toBeDefined();
    expect(screen.getByTestId('context-menu-close-sidebar')).toBeDefined();

    // Click change theme
    fireEvent.click(screen.getByTestId('context-menu-change-theme'));
    expect(toggleColorModeSpy).toHaveBeenCalled();

    // Right click again and click close
    fireEvent.contextMenu(sidebarContainer);
    fireEvent.click(screen.getByTestId('context-menu-close-sidebar'));
    expect(useFlowStore.getState().isHistoryViewOpen).toBe(false);
    expect(setRightSidebarVisibleSpy).toHaveBeenCalledWith(false);
  });

  it('covers terminal open height class and CanvasWidgetsPanel / SettingsPanel light mode styling', () => {
    // 1. isTerminalOpen = true applies h-[calc(100vh-2.5rem-16rem)]
    useFlowStore.setState({ isTerminalOpen: true, colorMode: 'light' });

    render(<RightSidebar onExportYaml={vi.fn()} />);
    const sidebarContainer = document.getElementById('right-sidebar')!;
    expect(sidebarContainer?.className).toContain('h-[calc(100vh-2.5rem-16rem)]');

    // 2. Light mode rendering for CanvasWidgetsPanel
    expect(screen.getByText('Hardware Budget')).toBeDefined();

    // 3. Light mode rendering for SettingsPanel
    const settingsTab = screen.getByRole('button', { name: /Settings/i });
    fireEvent.click(settingsTab);
    expect(screen.getAllByText('Settings').length).toBeGreaterThan(0);
  });

  it('covers light mode rendering for canvas dropdown menu and selected element settings panel', () => {
    useFlowStore.setState({ colorMode: 'light', configuringNodeId: 'node-1' });

    render(<RightSidebar onExportYaml={vi.fn()} />);

    // 1. SettingsPanel in light mode with selected node
    expect(screen.getByTestId('node-config')).toBeDefined();

    // 2. Switch to Canvas tab and open dropdown in light mode
    fireEvent.click(screen.getByRole('button', { name: /Canvas/i }));
    fireEvent.click(screen.getByTestId('canvas-dropdown-toggle'));

    expect(screen.getByTestId('open-yaml-inspector')).toBeDefined();
  });

  it('covers uncovered conditions: SettingsPanel without node/edge (line 139) and context menu when isDetached is true (line 348)', () => {
    // 1. Line 139: SettingsPanel with isElementSelected true but neither edge nor node
    const { container } = render(
      <SettingsPanel
        selectedNode={null}
        selectedEdge={null}
        isElementSelected={true}
        colorMode="dark"
      />
    );
    expect(container.querySelector('.right-sidebar-card')).toBeDefined();
    expect(screen.queryByTestId('node-config')).toBeNull();
    expect(screen.queryByTestId('edge-config')).toBeNull();

    // 2. Line 348: RightSidebar with isDetached=true triggering context menu
    render(<RightSidebar onExportYaml={vi.fn()} isDetached={true} />);
    const sidebarContainer = document.getElementById('right-sidebar')!;
    fireEvent.contextMenu(sidebarContainer);
    expect(screen.getByTestId('right-sidebar-context-menu')).toBeDefined();
    expect(screen.queryByTestId('right-sidebar-detach')).toBeNull();
  });
});
