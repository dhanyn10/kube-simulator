import { useState, useRef, useEffect, useMemo } from 'react';
import { useFlowStore, FlowState } from '@/store';
import { validateHpaTargets } from '@/features/simulation/simulationManager';
import { setMonitoringOpenWithReset } from '@/features/monitoring/systemMonitorSession';
import { buildMenuItems } from './menuBarItems';
import type { MenuBarActionCallbacks } from './menuBarItems';
import { useMenuBarUpdateCheck } from './useMenuBarUpdateCheck';

export type { SettingsTabTarget } from './menuBarItems';

type MenuBarStateOptions = MenuBarActionCallbacks;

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
  const setMonitoringOpen = setMonitoringOpenWithReset;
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
  const isAdminAuthenticated = useFlowStore((state: FlowState) => state.isAdminAuthenticated);
  const activeIdentity = useFlowStore((state: FlowState) => state.activeIdentity);
  const setKubeIamModalOpen = useFlowStore((state: FlowState) => state.setKubeIamModalOpen);
  const setTerminalCommandTreeModalOpen = useFlowStore((state: FlowState) => state.setTerminalCommandTreeModalOpen);
  const setResourceManagerOpen = useFlowStore((state: FlowState) => state.setResourceManagerOpen);
  const savedResourceLimits = useFlowStore((state: FlowState) => state.savedResourceLimits);
  const resetCanvasControlsVisibility = useFlowStore((state: FlowState) => state.resetCanvasControlsVisibility);
  const setCanvasGridSize = useFlowStore((state: FlowState) => state.setCanvasGridSize);

  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  const errorCount = logs.filter((l) => l.level === 'error' || l.level === 'fatal').length;
  const menuRef = useRef<HTMLDivElement>(null);

  const { effectiveUpdateInfo } = useMenuBarUpdateCheck();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menuItems = useMemo(() => buildMenuItems({
    onExportYaml, onImportFile, onSave, onSaveAs, onOpenProjects, onOpenScenarios, onOpenAbout, onOpenSettings, onNewArchitecture,
    colorMode, currentProject, nodes, edges,
    isSidebarVisible, isRightSidebarVisible, isHistoryViewOpen, isTerminalOpen, isAdminAuthenticated,
    setMonitoringOpen, setMonitoringDetached, setHistoryViewOpen, setSidebarVisible, setRightSidebarVisible,
    setLogModalOpen, setTerminalOpen, setTerminalCommandTreeModalOpen, setResourceManagerOpen,
    resetCanvasControlsVisibility, setCanvasGridSize,
  }), [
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
