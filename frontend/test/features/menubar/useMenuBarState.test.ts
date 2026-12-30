import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMenuBarState } from '@/features/menubar/useMenuBarState';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';

describe('useMenuBarState', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (globalThis as any).go;
    if ((globalThis as any).window) {
      delete (globalThis as any).window.go;
    }
    (globalThis as any).BrowserOpenURL = vi.fn();
    (window as any).BrowserOpenURL = vi.fn();
    useFlowStore.setState({
      colorMode: 'dark',
      nodes: [],
      edges: [],
      isScenarioModalOpen: false,
      isYamlModalOpen: false,
      isSettingsModalOpen: false,
      isTerminalCommandTreeModalOpen: false,
      simulatedUpdateInfo: null,
      loadScenario: vi.fn(),
    });
  });

  it('initializes menu items, handles click callbacks and menu actions', async () => {
    window.alert = vi.fn();
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    useFlowStore.setState({
      nodes: [{ id: 'int1', type: 'Internet', data: {} }],
      edges: [],
      currentProject: { id: 1, name: 'My Project' },
    });

    (globalThis as any).go = {
      main: {
        App: {
          UpdateProject: vi.fn().mockResolvedValue(true),
        },
      },
    };

    const { result, rerender } = renderHook(() => useMenuBarState(defaultProps));

    expect(result.current.menuItems).toHaveLength(5);
    expect(result.current.hasInternet).toBe(true);

    // Settings menu opens application settings on the selected tab
    const settingsMenu = result.current.menuItems.find((m) => m.label === 'Settings');
    const settingsViewItem = settingsMenu?.items.find((i) => i.label === 'View');
    const settingsCanvasItem = settingsMenu?.items.find((i) => i.label === 'Canvas');
    const settingsUtilitiesItem = settingsMenu?.items.find((i) => i.label === 'Utilities');
    const settingsLogsItem = settingsMenu?.items.find((i) => i.label === 'Logs');
    act(() => {
      settingsViewItem?.onClick?.();
      settingsCanvasItem?.onClick?.();
      settingsUtilitiesItem?.onClick?.();
      settingsLogsItem?.onClick?.();
    });
    expect(defaultProps.onOpenSettings).toHaveBeenCalledWith('view');
    expect(defaultProps.onOpenSettings).toHaveBeenCalledWith('canvas');
    expect(defaultProps.onOpenSettings).toHaveBeenCalledWith('utilities');
    expect(defaultProps.onOpenSettings).toHaveBeenCalledWith('logs');

    // Test Resource menu "Save" item for existing project
    let resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource');
    let saveItem = resourceMenu?.items.find((i) => i.label === 'Save Resource Layout');
    await act(async () => {
      await saveItem?.onClick?.();
    });
    expect((globalThis as any).go.main.App.UpdateProject).toHaveBeenCalledWith(1, expect.any(String));

    // Test View menu items (History, Utilities, Autofocus, Terminal, Logs)
    act(() => {
      useFlowStore.setState({ isRightSidebarVisible: false, isTerminalOpen: false });
    });
    rerender();

    let viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    let historyItem = viewMenu?.items.find((i) => i.label === 'History');
    act(() => {
      historyItem?.onClick?.();
    });
    expect(useFlowStore.getState().isHistoryViewOpen).toBe(true);
    expect(useFlowStore.getState().isRightSidebarVisible).toBe(true);

    rerender();
    viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    let utilitiesItem = viewMenu?.items.find((i) => i.label === 'Configuration Sidebar');
    act(() => {
      utilitiesItem?.onClick?.();
    });
    expect(useFlowStore.getState().isHistoryViewOpen).toBe(false);

    rerender();
    viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    utilitiesItem = viewMenu?.items.find((i) => i.label === 'Configuration Sidebar');

    // Click Utilities when isHistoryViewOpen is false (toggles right sidebar visibility from false to true)
    act(() => {
      utilitiesItem?.onClick?.();
    });
    expect(useFlowStore.getState().isRightSidebarVisible).toBe(true);

    rerender();
    viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    utilitiesItem = viewMenu?.items.find((i) => i.label === 'Configuration Sidebar');

    // Click Utilities again to toggle right sidebar visibility from true to false
    act(() => {
      utilitiesItem?.onClick?.();
    });
    expect(useFlowStore.getState().isRightSidebarVisible).toBe(false);

    let simulationItem = viewMenu?.items.find((i) => i.label === 'System Monitor');
    let componentsItem = viewMenu?.items.find((i) => i.label === 'Components');
    let logsItem = viewMenu?.items.find((i) => i.label === 'Logs');
    let terminalItem = viewMenu?.items.find((i) => i.label === 'Terminal');

    expect(viewMenu?.items.find((i) => i.label === 'Autofocus')).toBeUndefined();
    expect(viewMenu?.items.find((i) => i.label === 'Auto-open Terminal on Play')).toBeUndefined();

    act(() => {
      simulationItem?.onClick?.();
      componentsItem?.onClick?.();
      logsItem?.onClick?.();
      terminalItem?.onClick?.();
    });
    expect(useFlowStore.getState().isMonitoringOpen).toBe(true);
    expect(useFlowStore.getState().isLogModalOpen).toBe(true);
    expect(useFlowStore.getState().isTerminalOpen).toBe(true);

    // Test clicking monitoring menu item when isMonitoringDetached is true
    act(() => {
      useFlowStore.setState({ isMonitoringDetached: true });
    });
    rerender();
    viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    simulationItem = viewMenu?.items.find((i) => i.label === 'System Monitor');
    act(() => {
      simulationItem?.onClick?.();
    });

    // Test Help menu items (Take a Tour, About, Report Issue)
    const browserOpenSpy = vi.fn();
    (globalThis as any).BrowserOpenURL = browserOpenSpy;
    (window as any).BrowserOpenURL = browserOpenSpy;

    let helpMenu = result.current.menuItems.find((m) => m.label === 'Help');
    let tourItem = helpMenu?.items.find((i) => i.label === 'Take a Tour');
    let aboutItem = helpMenu?.items.find((i) => i.label === 'About');
    let reportIssueItem = helpMenu?.items.find((i) => i.label === 'Report Issue');

    // Test Terminal Commands click
    resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource');
    const termCmdsItem = resourceMenu?.items.find((i) => i.label === 'Terminal Commands');

    act(() => {
      tourItem?.onClick?.();
      aboutItem?.onClick?.();
      reportIssueItem?.onClick?.();
      termCmdsItem?.onClick?.();
    });
    expect(defaultProps.onOpenAbout).toHaveBeenCalled();
    expect(browserOpenSpy).toHaveBeenCalledWith('https://github.com/dhanyn10/kube-simulator/issues');
    expect(useFlowStore.getState().isTerminalCommandTreeModalOpen).toBe(true);

    // Test outside click to close active menu
    (result.current.menuRef as any).current = document.createElement('div');

    act(() => {
      result.current.setActiveMenu('File');
    });
    expect(result.current.activeMenu).toBe('File');

    // Test click inside menuRef does NOT close activeMenu (covers else branch of line 101)
    const menuEl = document.createElement('div');
    const innerBtn = document.createElement('button');
    menuEl.appendChild(innerBtn);
    document.body.appendChild(menuEl);
    (result.current.menuRef as any).current = menuEl;

    act(() => {
      result.current.setActiveMenu('File');
    });
    expect(result.current.activeMenu).toBe('File');

    act(() => {
      innerBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(result.current.activeMenu).toBe('File');

    // Clean up DOM
    document.body.removeChild(menuEl);

    // Test outside click to close active menu
    act(() => {
      const event = new MouseEvent('mousedown', { bubbles: true });
      document.dispatchEvent(event);
    });
    expect(result.current.activeMenu).toBeNull();
  });

  it('checks for updates in background and catches background check errors', async () => {
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '' }),
          CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: true, latestVersion: '1.1.0' }),
        },
      },
    };

    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    const { result } = renderHook(() => useMenuBarState(defaultProps));

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(result.current.effectiveUpdateInfo).toEqual({
      version: '1.1.0',
      releaseUrl: 'https://github.com/dhanyn10/kube-simulator/releases',
    });
  });

  it('handles update check returning updateAvailable false or null sysInfo version or custom releaseUrl', async () => {
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue(null),
          CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: false }),
        },
      },
    };

    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    const { result } = renderHook(() => useMenuBarState(defaultProps));

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(result.current.effectiveUpdateInfo).toBeNull();

    // Check with custom releaseUrl from update check
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '1.0.0' }),
          CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: true, latestVersion: '2.0.0', releaseUrl: 'https://custom-release-url.com' }),
        },
      },
    };

    const { result: customUrlResult } = renderHook(() => useMenuBarState(defaultProps));

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(customUrlResult.current.effectiveUpdateInfo).toEqual({
      version: '2.0.0',
      releaseUrl: 'https://custom-release-url.com',
    });
  });

  it('handles Resource Save for new/unsaved project (onOpenProjects fallback) and UpdateProject returning false', async () => {
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    useFlowStore.setState({ currentProject: null });

    const { result, rerender } = renderHook(() => useMenuBarState(defaultProps));

    let resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource');
    let saveItem = resourceMenu?.items.find((i) => i.label === 'Save Resource Layout');

    await act(async () => {
      await saveItem?.onClick?.();
    });
    expect(defaultProps.onOpenProjects).toHaveBeenCalled();

    // Test when currentProject.id === -1
    useFlowStore.setState({ currentProject: { id: -1, name: 'Unsaved Project' } });
    rerender();

    resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource');
    saveItem = resourceMenu?.items.find((i) => i.label === 'Save Resource Layout');

    await act(async () => {
      await saveItem?.onClick?.();
    });
    expect(defaultProps.onOpenProjects).toHaveBeenCalled();

    // Test when UpdateProject fails (returns false)
    useFlowStore.setState({ currentProject: { id: 2, name: 'Project 2' } });
    (globalThis as any).go = {
      main: {
        App: {
          UpdateProject: vi.fn().mockResolvedValue(false),
        },
      },
    };
    rerender();

    resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource');
    saveItem = resourceMenu?.items.find((i) => i.label === 'Save Resource Layout');

    await act(async () => {
      await saveItem?.onClick?.();
    });
    expect((globalThis as any).go.main.App.UpdateProject).toHaveBeenCalledWith(2, expect.any(String));
    expect(useFlowStore.getState().isLogModalOpen).toBe(true);
    expect(useFlowStore.getState().logs.some(l => l.level === 'error' && l.message.includes('Failed to save resource architecture'))).toBe(true);
  });

  it('handles partial App object without CheckForUpdates and simulatedUpdateInfo override', async () => {
    // 1. Partial App object without CheckForUpdates
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '1.0.0' }),
        },
      },
    };

    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    const { result: partialAppResult } = renderHook(() => useMenuBarState(defaultProps));

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(partialAppResult.current.effectiveUpdateInfo).toBeNull();

    // 2. Background update check error catch with rejected promise
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockRejectedValue(new Error('Network error')),
        },
      },
    };

    useFlowStore.setState({
      simulatedUpdateInfo: { latestVersion: '2.0.0', releaseUrl: 'https://example.com' },
    });

    const { result } = renderHook(() => useMenuBarState(defaultProps));

    expect(result.current.effectiveUpdateInfo).toEqual({
      version: '2.0.0',
      releaseUrl: 'https://example.com',
    });
  });

  it('covers System Monitor label even when isMonitoringDetached is true and History item when right sidebar is already visible', () => {
    useFlowStore.setState({
      isMonitoringOpen: true,
      isMonitoringDetached: true,
      isRightSidebarVisible: true,
    });

    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    const { result } = renderHook(() => useMenuBarState(defaultProps));

    const viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    const monitoringItem = viewMenu?.items.find((i) => i.label === 'System Monitor');
    expect(monitoringItem).toBeDefined();
    expect(viewMenu?.items.find((i) => i.label === 'Monitoring: Detached')).toBeUndefined();
    expect(viewMenu?.items.find((i) => i.label === 'Simulation')).toBeUndefined();

    const historyItem = viewMenu?.items.find((i) => i.label === 'History');
    act(() => {
      historyItem?.onClick?.();
    });
    expect(useFlowStore.getState().isHistoryViewOpen).toBe(true);
  });

  it('shows View > Open DevTools only when admin is authenticated and calls the gateway on click', async () => {
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    useFlowStore.setState({ isAdminAuthenticated: false });
    const { result, rerender } = renderHook(() => useMenuBarState(defaultProps));

    let viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    expect(viewMenu?.items.find((i) => i.label === 'Open DevTools')).toBeUndefined();

    // After admin login the item appears (menuItems deps include isAdminAuthenticated)
    const openDevToolsSpy = vi.spyOn(getBackendGateway(), 'openDevTools').mockResolvedValue(undefined);
    act(() => {
      useFlowStore.setState({ isAdminAuthenticated: true });
      rerender();
    });
    viewMenu = result.current.menuItems.find((m) => m.label === 'View');
    const devToolsItem = viewMenu?.items.find((i) => i.label === 'Open DevTools');
    expect(devToolsItem).toBeDefined();

    await act(async () => {
      await devToolsItem?.onClick?.();
    });
    expect(openDevToolsSpy).toHaveBeenCalledTimes(1);

    openDevToolsSpy.mockRestore();
    useFlowStore.setState({ isAdminAuthenticated: false });
  });

  it('covers uncovered conditions in useMenuBarState: isMounted state during async update check, errorCount with fatal log level, and successful Resource Save alert', async () => {
    // 1. Unmount component while checkForUpdatesBg promise is in flight (isMounted evaluates to false)
    let resolveSystemInfo: (val: any) => void = () => {};
    const systemInfoPromise = new Promise((resolve) => {
      resolveSystemInfo = resolve;
    });

    const appMock = {
      GetSystemInfo: vi.fn().mockImplementation(() => systemInfoPromise),
      CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: true, latestVersion: '3.0.0' }),
      UpdateProject: vi.fn().mockResolvedValue(true),
    };
    (globalThis as any).go = { main: { App: appMock } };

    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    const { result, unmount } = renderHook(() => useMenuBarState(defaultProps));

    // Unmount before system info resolves
    unmount();

    await act(async () => {
      resolveSystemInfo({ version: '1.0.0' });
      await new Promise((r) => setTimeout(r, 10));
    });

    // 2. Test errorCount including logs with level === 'fatal'
    useFlowStore.setState({
      logs: [
        { id: '1', level: 'info', message: 'info log', timestamp: '12:00' },
        { id: '2', level: 'error', message: 'error log', timestamp: '12:01' },
        { id: '3', level: 'fatal', message: 'fatal log', timestamp: '12:02' },
      ] as any,
    });

    const { result: logHook } = renderHook(() => useMenuBarState(defaultProps));
    expect(logHook.current.errorCount).toBe(2);

    // 3. Test Resource Save click when UpdateProject returns true to verify log and lastSavedSnapshot update
    useFlowStore.setState({
      nodes: [{ id: 'n1', type: 'Pod', data: {} } as any],
      edges: [],
      currentProject: { id: 10, name: 'Active Project' },
    });

    const updateProjectMock = vi.fn().mockResolvedValue(true);
    (globalThis as any).go = {
      main: {
        App: {
          UpdateProject: updateProjectMock,
        },
      },
    };

    const { result: saveHook } = renderHook(() => useMenuBarState(defaultProps));
    const resourceMenu = saveHook.current.menuItems.find((m) => m.label === 'Resource');
    const saveItem = resourceMenu?.items.find((i) => i.label === 'Save Resource Layout');

    await act(async () => {
      saveItem?.onClick?.();
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(updateProjectMock).toHaveBeenCalledWith(10, expect.any(String));
    expect(useFlowStore.getState().lastSavedSnapshot).toBe(JSON.stringify({ nodes: [{ id: 'n1', type: 'Pod', data: {} }], edges: [] }));
    expect(useFlowStore.getState().logs.some(l => l.level === 'info' && l.message.includes('saved successfully'))).toBe(true);
  });

  it('triggers Report Issue onClick directly to cover BrowserOpenURL call', () => {
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    const { result } = renderHook(() => useMenuBarState(defaultProps));
    const helpMenu = result.current.menuItems.find((m) => m.label === 'Help');
    const reportIssueItem = helpMenu?.items.find((i) => i.label === 'Report Issue');

    act(() => {
      reportIssueItem?.onClick?.();
    });

    expect((globalThis as any).BrowserOpenURL).toHaveBeenCalledWith('https://github.com/dhanyn10/kube-simulator/issues');
  });

  it('covers window.go missing, app without CheckForUpdates, update without latestVersion, and default releaseUrl fallback', async () => {
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    // 1. globalThis.go is undefined
    delete (globalThis as any).go;
    const { result: noGoResult } = renderHook(() => useMenuBarState(defaultProps));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(noGoResult.current.effectiveUpdateInfo).toBeNull();

    // 2. App object exists with GetSystemInfo but missing CheckForUpdates
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '1.0.0' }),
        },
      },
    };
    const { result: noCheckUpdatesResult } = renderHook(() => useMenuBarState(defaultProps));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(noCheckUpdatesResult.current.effectiveUpdateInfo).toBeNull();

    // 3. CheckForUpdates returns updateAvailable: true but latestVersion is empty/undefined
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '1.0.0' }),
          CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: true, latestVersion: '' }),
        },
      },
    };
    const { result: noVersionResult } = renderHook(() => useMenuBarState(defaultProps));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(noVersionResult.current.effectiveUpdateInfo).toBeNull();

    // 4. CheckForUpdates returns updateAvailable: true, latestVersion: '2.0.0', but releaseUrl is undefined -> falls back to default URL
    (globalThis as any).go = {
      main: {
        App: {
          GetSystemInfo: vi.fn().mockResolvedValue({ version: '1.0.0' }),
          CheckForUpdates: vi.fn().mockResolvedValue({ updateAvailable: true, latestVersion: '2.0.0', releaseUrl: undefined }),
        },
      },
    };
    const { result: defaultUrlResult } = renderHook(() => useMenuBarState(defaultProps));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(defaultUrlResult.current.effectiveUpdateInfo).toEqual({
      version: '2.0.0',
      releaseUrl: 'https://github.com/dhanyn10/kube-simulator/releases',
    });
  });

  it('handles New Architecture action with and without onNewArchitecture callback', () => {
    const onNewArchitecture = vi.fn();
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
      onNewArchitecture,
    };

    const { result, rerender } = renderHook((props) => useMenuBarState(props), {
      initialProps: defaultProps,
    });

    const fileMenu = result.current.menuItems.find((m) => m.label === 'File')!;
    const newArchItem = fileMenu.items.find((i) => i.label === 'New Architecture')!;

    // 1. With callback
    act(() => {
      newArchItem.onClick?.();
    });
    expect(onNewArchitecture).toHaveBeenCalledTimes(1);

    // 2. Without callback (resets state)
    useFlowStore.setState({
      nodes: [{ id: 'test-node', type: 'Pod', data: {} } as any],
      edges: [{ id: 'test-edge', source: 'a', target: 'b' } as any],
      currentProject: { id: 5, name: 'Proj' },
      lastSavedSnapshot: 'something',
    });

    rerender({ ...defaultProps, onNewArchitecture: undefined });
    const updatedFileMenu = result.current.menuItems.find((m) => m.label === 'File')!;
    const updatedNewArchItem = updatedFileMenu.items.find((i) => i.label === 'New Architecture')!;

    act(() => {
      updatedNewArchItem.onClick?.();
    });
    expect(useFlowStore.getState().nodes).toEqual([]);
    expect(useFlowStore.getState().edges).toEqual([]);
    expect(useFlowStore.getState().currentProject).toBeNull();
    expect(useFlowStore.getState().lastSavedSnapshot).toBe('');
  });

  it('handles save error exceptions with error message and fallback string', async () => {
    const defaultProps = {
      onExportYaml: vi.fn(),
      onImportFile: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
      onOpenProjects: vi.fn(),
      onOpenScenarios: vi.fn(),
      onOpenAbout: vi.fn(),
      onOpenSettings: vi.fn(),
    };

    useFlowStore.setState({
      currentProject: { id: 10, name: 'Faulty Project' },
      nodes: [],
      edges: [],
    });

    // 1. UpdateProject throws Error with message
    (globalThis as any).go = {
      main: {
        App: {
          UpdateProject: vi.fn().mockRejectedValue(new Error('Disk write error')),
        },
      },
    };

    const { result, rerender } = renderHook(() => useMenuBarState(defaultProps));
    const resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource')!;
    const saveItem = resourceMenu.items.find((i) => i.label === 'Save Resource Layout')!;

    await act(async () => {
      await saveItem.onClick?.();
    });

    expect(useFlowStore.getState().isLogModalOpen).toBe(true);
    expect(
      useFlowStore.getState().logs.some(
        (l) => l.level === 'error' && l.message.includes('Disk write error')
      )
    ).toBe(true);

    // 2. UpdateProject throws non-Error without message
    (globalThis as any).go = {
      main: {
        App: {
          UpdateProject: vi.fn().mockRejectedValue('network failure string'),
        },
      },
    };
    rerender();

    await act(async () => {
      await saveItem.onClick?.();
    });

    expect(
      useFlowStore.getState().logs.some(
        (l) => l.level === 'error' && l.message.includes('Unknown error occurred while saving')
      )
    ).toBe(true);
  });

  it('opens Resource Manager when Resource > Resource Manager is clicked', () => {
    useFlowStore.setState({ isResourceManagerOpen: false });
    const { result } = renderHook(() =>
      useMenuBarState({
        onExportYaml: vi.fn(),
        onImportFile: vi.fn(),
        onSave: vi.fn(),
        onSaveAs: vi.fn(),
        onOpenProjects: vi.fn(),
        onOpenScenarios: vi.fn(),
        onOpenAbout: vi.fn(),
        onOpenSettings: vi.fn(),
      })
    );

    const resourceMenu = result.current.menuItems.find((m) => m.label === 'Resource');
    const rmItem = resourceMenu?.items.find((i) => i.label === 'Resource Manager');
    act(() => {
      rmItem?.onClick?.();
    });

    expect(useFlowStore.getState().isResourceManagerOpen).toBe(true);
  });
});
