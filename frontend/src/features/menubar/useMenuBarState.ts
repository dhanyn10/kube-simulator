import { useState, useRef, useEffect, useMemo } from 'react';

declare const BrowserOpenURL: (url: string) => void;
import {
  FileCode, Save, Upload, FolderOpen, BookOpen, Info, Bug,
  Activity, Bell, PlayCircle, Sliders, Terminal, FilePlus, Eye, Grid, RefreshCw, ScrollText
} from 'lucide-react';
import { useFlowStore, FlowState } from '@/store';
import { validateHpaTargets } from '@/store/slices/simulationManager';
import { startTour } from '@/lib/tour';
import { getBackendGateway } from '@/gateway';
import { DEFAULT_CANVAS_GRID_SIZE } from '@/lib/layoutGeometry';

export type SettingsTabTarget = 'view' | 'canvas' | 'utilities' | 'logs';

export interface MenuBarStateOptions {
  readonly onExportYaml: () => void;
  readonly onImportFile: () => void;
  readonly onSave: () => void;
  readonly onSaveAs: () => void;
  readonly onOpenProjects: () => void;
  readonly onOpenScenarios: () => void;
  readonly onOpenAbout: () => void;
  readonly onOpenSettings: (tab?: SettingsTabTarget) => void;
  readonly onNewArchitecture?: () => void;
}

/**
 * Builds the application menu bar: menu definitions, store-backed view toggles,
 * simulation controls, update banner state, and outside-click handling.
 *
 * @param options - Callbacks for file actions (export, import, save, save as,
 * open projects/scenarios, about, settings) and the optional new-architecture
 * handler.
 * @returns Theme and simulation flags with start/stop controls, menu visibility
 * state (`activeMenu`, `menuRef`, `menuItems`), validation flags (`canStart`,
 * `hasHpaValidationError`), and update/identity information.
 * @remarks Runs a background update check on mount and closes the open menu when
 * a click lands outside `menuRef`.
 */
export const useMenuBarState = ({
  onExportYaml,
  onImportFile,
  onSave,
  onSaveAs,
  onOpenProjects,
  onOpenScenarios,
  onOpenAbout,
  onOpenSettings,
  onNewArchitecture,
}: MenuBarStateOptions) => {
  const colorMode = useFlowStore((state: FlowState) => state.colorMode);
  const toggleColorMode = useFlowStore((state: FlowState) => state.toggleColorMode);
  const currentProject = useFlowStore((state: FlowState) => state.currentProject);
  const nodes = useFlowStore((state: FlowState) => state.nodes);
  const edges = useFlowStore((state: FlowState) => state.edges);
  const isSimulating = useFlowStore((state: FlowState) => state.isSimulating);
  const startSimulation = useFlowStore((state: FlowState) => state.startSimulation);
  const stopSimulation = useFlowStore((state: FlowState) => state.stopSimulation);
  const isMonitoringOpen = useFlowStore((state: FlowState) => state.isMonitoringOpen);
  const setMonitoringOpen = useFlowStore((state: FlowState) => state.setMonitoringOpen);
  const setMonitoringDetached = useFlowStore((state: FlowState) => state.setMonitoringDetached);
  const isSidebarVisible = useFlowStore((state: FlowState) => state.isSidebarVisible);
  const isRightSidebarVisible = useFlowStore((state: FlowState) => state.isRightSidebarVisible);
  const isHistoryViewOpen = useFlowStore((state: FlowState) => state.isHistoryViewOpen);
  const setHistoryViewOpen = useFlowStore((state: FlowState) => state.setHistoryViewOpen);
  const setSidebarVisible = useFlowStore((state: FlowState) => state.setSidebarVisible);
  const setRightSidebarVisible = useFlowStore((state: FlowState) => state.setRightSidebarVisible);
  const logs = useFlowStore((state: FlowState) => state.logs);
  const setLogModalOpen = useFlowStore((state: FlowState) => state.setLogModalOpen);
  const isTerminalOpen = useFlowStore((state: FlowState) => state.isTerminalOpen);
  const setTerminalOpen = useFlowStore((state: FlowState) => state.setTerminalOpen);
  const simulatedUpdateInfo = useFlowStore((state: FlowState) => state.simulatedUpdateInfo);
  const isAdminAuthenticated = useFlowStore((state: FlowState) => state.isAdminAuthenticated);
  const activeIdentity = useFlowStore((state: FlowState) => state.activeIdentity);
  const setKubeIamModalOpen = useFlowStore((state: FlowState) => state.setKubeIamModalOpen);
  const setTerminalCommandTreeModalOpen = useFlowStore((state: FlowState) => state.setTerminalCommandTreeModalOpen);
  const setResourceManagerOpen = useFlowStore((state: FlowState) => state.setResourceManagerOpen);
  const savedResourceLimits = useFlowStore((state: FlowState) => state.savedResourceLimits);
  const resetCanvasControlsVisibility = useFlowStore((state: FlowState) => state.resetCanvasControlsVisibility);
  const setCanvasGridSize = useFlowStore((state: FlowState) => state.setCanvasGridSize);

  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [updateAvailableInfo, setUpdateAvailableInfo] = useState<{ version: string; releaseUrl: string } | null>(null);

  const errorCount = logs.filter((l) => l.level === 'error' || l.level === 'fatal').length;
  const menuRef = useRef<HTMLDivElement>(null);

  // Background update check on mount
  useEffect(() => {
    let isMounted = true;
    const checkForUpdatesBg = async () => {
      try {
        const rawApp = (globalThis as any).go?.main?.App;
        const gateway = getBackendGateway();

        let sysInfo: any = null;
        if (rawApp?.GetSystemInfo) {
          sysInfo = await rawApp.GetSystemInfo();
        } else {
          sysInfo = await gateway.getSystemInfo();
        }

        const currentVer = sysInfo?.version || '';

        let update: any = null;
        if (rawApp?.CheckForUpdates) {
          update = await rawApp.CheckForUpdates(currentVer);
        } else {
          update = await gateway.checkForUpdates(currentVer);
        }

        if (isMounted && update?.updateAvailable && update?.latestVersion) {
          setUpdateAvailableInfo({
            version: update.latestVersion,
            releaseUrl: update.releaseUrl || 'https://github.com/dhanyn10/kube-simulator/releases',
          });
        }
      } catch {
        // Ignore background network check errors
      }
    };

    void checkForUpdatesBg();
    return () => { isMounted = false; };
  }, []);

  // Sync with simulated admin update info if activated
  const effectiveUpdateInfo = useMemo(() => {
    if (simulatedUpdateInfo) {
      return { version: simulatedUpdateInfo.latestVersion, releaseUrl: simulatedUpdateInfo.releaseUrl };
    }
    return updateAvailableInfo;
  }, [simulatedUpdateInfo, updateAvailableInfo]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menuItems = useMemo(() => {
    return [
      {
        label: 'File',
        items: [
          {
            label: 'New Architecture',
            icon: FilePlus,
            onClick: () => {
              if (onNewArchitecture) {
                onNewArchitecture();
              } else {
                useFlowStore.setState({ nodes: [], edges: [], currentProject: null, lastSavedSnapshot: '' });
              }
            },
            shortcut: 'Ctrl+N',
          },
          { label: 'Open Project...', icon: FolderOpen, onClick: onOpenProjects, shortcut: 'Ctrl+O' },
          { label: 'Save', icon: Save, onClick: onSave, shortcut: 'Ctrl+S' },
          { label: 'Save As...', icon: Save, onClick: onSaveAs, shortcut: 'Ctrl+Shift+S' },
          { type: 'separator' as const },
          { label: 'Import File...', icon: Upload, onClick: onImportFile },
          { label: 'Export YAML', icon: FileCode, onClick: onExportYaml },
        ]
      },
      {
        label: 'Resource',
        items: [
          { label: 'Resource Manager', icon: FolderOpen, onClick: () => setResourceManagerOpen(true) },
          { label: 'Terminal Commands', icon: Terminal, onClick: () => setTerminalCommandTreeModalOpen(true) },
          { type: 'separator' as const },
          { label: 'Scenarios', icon: BookOpen, onClick: onOpenScenarios },
          { type: 'separator' as const },
          {
            label: 'Save Resource Layout',
            icon: Save,
            onClick: () => {
              const performSave = async () => {
                if (currentProject?.id !== undefined && currentProject.id !== -1) {
                  const content = JSON.stringify({ nodes, edges });
                  try {
                    const success = await getBackendGateway().updateProject(currentProject.id, content);
                    if (success) {
                      useFlowStore.setState({ lastSavedSnapshot: content });
                      useFlowStore.getState().addLog('info', `Resource architecture "${currentProject.name}" saved successfully.`, 'System');
                    } else {
                      useFlowStore.getState().addLog('error', `Failed to save resource architecture "${currentProject.name}".`, 'System');
                      useFlowStore.getState().setLogModalOpen(true);
                    }
                  } catch (err: any) {
                    const msg = err?.message || 'Unknown error occurred while saving';
                    useFlowStore.getState().addLog('error', `Failed to save resource architecture: ${msg}`, 'System');
                    useFlowStore.getState().setLogModalOpen(true);
                  }
                } else {
                  onOpenProjects();
                }
              };
              void performSave();
            }
          },
        ]
      },
      {
        label: 'View',
        items: [
          {
            label: 'System Monitor',
            icon: Activity,
            onClick: () => {
              void getBackendGateway().openSimulationWindow();
              setMonitoringDetached(true);
              setMonitoringOpen(true);
            }
          },
          {
            label: 'Components',
            checked: isSidebarVisible,
            onClick: () => setSidebarVisible(!isSidebarVisible)
          },
          {
            label: 'Configuration Sidebar',
            checked: isRightSidebarVisible && !isHistoryViewOpen,
            onClick: () => {
              if (isHistoryViewOpen) {
                setHistoryViewOpen(false);
              } else {
                setRightSidebarVisible(!isRightSidebarVisible);
              }
            }
          },
          { type: 'separator' as const },
          {
            label: 'Logs',
            icon: Bell,
            onClick: () => setLogModalOpen(true)
          },
          {
            label: 'History',
            icon: Sliders,
            onClick: () => {
              if (!isRightSidebarVisible) {
                setRightSidebarVisible(true);
              }
              setHistoryViewOpen(true);
            }
          },
          {
            label: 'Terminal',
            icon: Terminal,
            onClick: () => setTerminalOpen(!isTerminalOpen)
          },
          ...(isAdminAuthenticated
            ? [
                { type: 'separator' as const },
                {
                  label: 'Open DevTools',
                  icon: Terminal,
                  onClick: () => {
                    void getBackendGateway().openDevTools();
                  }
                }
              ]
            : []),
          { type: 'separator' as const },
          {
            label: 'Reset Layout',
            icon: RefreshCw,
            onClick: () => {
              setHistoryViewOpen(false);
              setSidebarVisible(true);
              setRightSidebarVisible(true);
              setMonitoringOpen(false);
              setTerminalOpen(false);
              resetCanvasControlsVisibility();
              setCanvasGridSize(DEFAULT_CANVAS_GRID_SIZE);
            }
          }
        ]
      },
      {
        label: 'Settings',
        items: [
          { label: 'View', icon: Eye, onClick: () => onOpenSettings('view') },
          { label: 'Canvas', icon: Grid, onClick: () => onOpenSettings('canvas') },
          { label: 'Utilities', icon: Sliders, onClick: () => onOpenSettings('utilities') },
          { label: 'Logs', icon: ScrollText, onClick: () => onOpenSettings('logs') },
        ]
      },
      {
        label: 'Help',
        items: [
          { label: 'Take a Tour', icon: PlayCircle, onClick: () => startTour(colorMode) },
          { label: 'About', icon: Info, onClick: onOpenAbout },
          { label: 'Report Issue', icon: Bug, onClick: () => BrowserOpenURL('https://github.com/dhanyn10/kube-simulator/issues') },
        ]
      }
    ];
  }, [
    onSave, onSaveAs, onImportFile, onExportYaml, onOpenProjects, onOpenScenarios, onOpenAbout, onOpenSettings, onNewArchitecture,
    currentProject, nodes, edges, colorMode,
    isMonitoringOpen, setMonitoringOpen, setMonitoringDetached,
    isSidebarVisible, isRightSidebarVisible, isHistoryViewOpen, setHistoryViewOpen,
    setSidebarVisible, setRightSidebarVisible,
    setLogModalOpen, isTerminalOpen, setTerminalOpen, setTerminalCommandTreeModalOpen,
    isAdminAuthenticated, savedResourceLimits, resetCanvasControlsVisibility, setCanvasGridSize
  ]);

  const hasInternet = useMemo(() => nodes.some((n: any) => n.type === 'Internet'), [nodes]);
  const canStart = hasInternet;

  const hasHpaValidationError = useMemo(
    () => !validateHpaTargets(nodes, edges, savedResourceLimits),
    [nodes, edges, savedResourceLimits]
  );

  return {
    colorMode,
    toggleColorMode,
    isSimulating,
    startSimulation,
    stopSimulation,
    hasInternet,
    canStart,
    hasHpaValidationError,
    isAdminAuthenticated,
    activeIdentity,
    setKubeIamModalOpen,
    effectiveUpdateInfo,
    errorCount,
    setLogModalOpen,
    activeMenu,
    setActiveMenu,
    menuRef,
    menuItems,
  };
};
