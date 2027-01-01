import { lazy, Suspense, useState, useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { logger } from '@/features/logging/logger';
import {
  Sidebar,
  RightSidebar,
} from '@/features/layout';
import { useSidebarSync } from '@/hooks/useSidebarSync';
import { useTerminalSync } from '@/features/terminal';
import { MenuBar } from '@/features/menubar';
import { SidebarContextMenu, useGlobalContextMenu } from '@/features/ui';
import { useSimulationSync } from '@/features/monitoring';
import { useCanvasNodes } from '@/features/nodes';
import { classNames } from './lib/utils';
import { useFlowStore } from './store';
import { useHistory } from './hooks/useHistory';
import { useDropHandler } from './hooks/useDropHandler';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useCanvasNavigation } from './hooks/useCanvasNavigation';
import { useFileSystem } from './hooks/useFileSystem';
import { useThemeSync } from './hooks/useThemeSync';
import { useCanvasHandlers } from './hooks/useCanvasHandlers';
import { useAppInit, useAttachmentHandlers } from './hooks/useAppHelpers';
import { useDeleteKeyHandler } from './hooks/useDeleteKeyHandler';
import { useArchitectureActions } from './hooks/useArchitectureActions';
import { useAppOverlayFlags } from './hooks/useModalOverlayFlags';
import { AppFlowCanvas } from './AppFlowCanvas';
import { AppWorkspaceModals } from './AppWorkspaceModals';
import { AppAttachmentModals } from './AppAttachmentModals';
import { AppResourceModals } from './AppResourceModals';

const LazyAppDetachedView = lazy(() =>
  import('./AppDetachedView').then((module) => ({ default: module.AppDetachedView }))
);

export default function App() {
  useThemeSync();
  useSimulationSync();
  useSidebarSync();
  const terminalSync = useTerminalSync();
  const [searchParams] = useState(() => new URLSearchParams(globalThis.location.search));
  const mode = searchParams.get('mode');
  const isDetachedMode = mode === 'monitoring';
  const isDetachedLeftSidebar = mode === 'sidebar-left';
  const isDetachedRightSidebar = mode === 'sidebar-right';
  const isDetachedTerminal = mode === 'terminal';
  const isDetachedTrafficProfile = mode === 'traffic-profile';
  const isDetachedView = isDetachedMode || isDetachedLeftSidebar || isDetachedRightSidebar ||
    isDetachedTerminal || isDetachedTrafficProfile;

  useEffect(() => {
    logger.info('[App] Render mode:', mode || 'canvas');
  }, [mode]);

  (globalThis as any).useFlowStore = useFlowStore;

  const nodes = useCanvasNodes();
  const edges = useFlowStore((state) => state.edges);

  const onNodesChange = useFlowStore((state) => state.onNodesChange);
  const onEdgesChange = useFlowStore((state) => state.onEdgesChange);
  const onConnect = useFlowStore((state) => state.onConnect);
  const onReconnect = useFlowStore((state) => state.onReconnect);
  const addNode = useFlowStore((state) => state.addNode);
  const deleteNodes = useFlowStore((state) => state.deleteNodes);
  const onPaneClick = useFlowStore((state) => state.onPaneClick);
  const onNodeDragStart = useFlowStore((state) => state.onNodeDragStart);
  const onNodeDrag = useFlowStore((state) => state.onNodeDrag);
  const onNodeDragStop = useFlowStore((state) => state.onNodeDragStop);
  const colorMode = useFlowStore((state) => state.colorMode);
  const cardDensity = useFlowStore((state) => state.cardDensity);
  const isSidebarVisible = useFlowStore((state) => state.isSidebarVisible);
  const isRightSidebarVisible = useFlowStore((state) => state.isRightSidebarVisible);
  const isSidebarDetached = useFlowStore((state) => state.isSidebarDetached);
  const isRightSidebarDetached = useFlowStore((state) => state.isRightSidebarDetached);
  const isTerminalDetached = useFlowStore((state) => state.isTerminalDetached);
  const setGlobalEdgeColors = useFlowStore((state) => state.setGlobalEdgeColors);
  const activeOverviewModal = useFlowStore((state) => state.activeOverviewModal);
  const setActiveOverviewModal = useFlowStore((state) => state.setActiveOverviewModal);
  const copyNodes = useFlowStore((state) => state.copyNodes);
  const pasteNodes = useFlowStore((state) => state.pasteNodes);
  const groupNodes = useFlowStore((state) => state.groupNodes);
  const ungroupNodes = useFlowStore((state) => state.ungroupNodes);
  const setSystemResources = useFlowStore((state) => state.setSystemResources);
  const canvasBgVariant = useFlowStore((state) => state.canvasBgVariant);
  const canvasBgColor = useFlowStore((state) => state.canvasBgColor);
  const canvasBgOpacity = useFlowStore((state) => state.canvasBgOpacity);
  const canvasGridSize = useFlowStore((state) => state.canvasGridSize);
  const loadSettingsJson = useFlowStore((state) => state.loadSettingsJson);

  const [isFileBackstageOpen, setIsFileBackstageOpen] = useState(false);
  const [isProjectOpen, setIsProjectOpen] = useState(false);
  const [isScenarioOpen, setIsScenarioOpen] = useState(false);
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'view' | 'canvas' | 'utilities' | 'logs'>('view');
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);

  const isInternetProfileModalOpen = useFlowStore((state) => state.isInternetProfileModalOpen);
  const internetProfileTargetId = useFlowStore((state) => state.internetProfileTargetId);
  const internetProfileNode = useFlowStore((state) =>
    internetProfileTargetId ? state.nodes.find((n) => n.id === internetProfileTargetId) : null
  );
  const isResourceManagerOpen = useFlowStore((state) => state.isResourceManagerOpen);
  const resourceManagerTargetImage = useFlowStore((state) => state.resourceManagerTargetImage);
  const setResourceManagerOpen = useFlowStore((state) => state.setResourceManagerOpen);

  const { defaultContextMenu, setDefaultContextMenu } = useGlobalContextMenu();

  useAppInit(isDetachedMode || isDetachedTrafficProfile, loadSettingsJson, setGlobalEdgeColors, setSystemResources, setIsAboutDialogOpen);

  const { screenToFlowPosition } = useReactFlow();
  const { handleUndo, handleRedo } = useHistory();
  const { handleExportFile, handleImportFile } = useFileSystem(nodes, edges);
  const { onDragOver, onDragLeave, onDrop } = useDropHandler(screenToFlowPosition);

  const {
    contextMenu,
    setContextMenu,
    isYamlOpen,
    setIsYamlOpen,
    yamlContent,
    onNodeContextMenu,
    onPaneContextMenu,
    onNodeClick,
    onEdgeClick,
    handleExport,
  } = useCanvasHandlers();

  const attachmentHandlers = useAttachmentHandlers();

  const { isModalOverlayActive, isNavBlocked } = useAppOverlayFlags({
    isFileBackstageOpen,
    isProjectOpen,
    isResourceManagerOpen,
    isScenarioOpen,
    isAboutDialogOpen,
    isSettingsOpen,
    isSaveModalOpen,
    isYamlOpen,
    attachmentHandlers,
    isTerminalDetached,
  });

  useCanvasNavigation({ disabled: isNavBlocked || isDetachedView });
  useDeleteKeyHandler();

  const { handleSave, handleNewArchitecture } = useArchitectureActions(setIsSaveModalOpen);

  useKeyboardShortcuts({
    onUndo: handleUndo,
    onRedo: handleRedo,
    onCopy: copyNodes,
    onPaste: pasteNodes,
    onGroup: () => {
      const selectedIds = nodes.filter((n) => n.selected).map((n) => n.id);
      if (selectedIds.length > 1) groupNodes(selectedIds);
    },
    onUngroup: () => {
      const selectedIds = nodes.filter((n) => n.selected).map((n) => n.id);
      if (selectedIds.length > 0) ungroupNodes(selectedIds);
    },
    onSave: handleSave,
  });

  if (isDetachedView) {
    return (
      <Suspense fallback={null}>
        <LazyAppDetachedView mode={mode} syncActions={terminalSync} />
      </Suspense>
    );
  }

  return (
    <div
      className={classNames(
        'flex flex-col h-screen w-screen overflow-hidden font-sans antialiased',
        colorMode === 'dark' ? 'bg-slate-950 text-slate-200 dark' : 'bg-white text-slate-800 light'
      )}
    >
      <MenuBar
        onExportYaml={handleExport}
        onImportFile={handleImportFile}
        onSave={handleSave}
        onSaveAs={() => setIsSaveModalOpen(true)}
        onOpenProjects={() => setIsSaveModalOpen(true)}
        onOpenScenarios={() => setIsScenarioOpen(true)}
        onOpenAbout={() => setIsAboutDialogOpen(true)}
        onOpenSettings={(tab = 'view') => {
          setSettingsInitialTab(tab);
          setIsSettingsOpen(true);
        }}
        onNewArchitecture={handleNewArchitecture}
      />

      <div className="flex flex-1 overflow-hidden">
        {isSidebarVisible && !isSidebarDetached && (
          <Sidebar onAddNode={addNode} />
        )}

        <main id="canvas-main" className="flex-1 relative" data-card-density={cardDensity}>
          <AppFlowCanvas
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onReconnect={onReconnect}
            onNodeDragStart={onNodeDragStart}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            onNodeClick={onNodeClick}
            onEdgeClick={onEdgeClick}
            onPaneClick={onPaneClick}
            onNodeContextMenu={onNodeContextMenu}
            onPaneContextMenu={onPaneContextMenu}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onNodesDelete={deleteNodes}
            isModalOverlayActive={isModalOverlayActive}
            colorMode={colorMode}
            canvasBgVariant={canvasBgVariant}
            canvasBgColor={canvasBgColor}
            canvasBgOpacity={canvasBgOpacity}
            canvasGridSize={canvasGridSize}
          />

          <AppWorkspaceModals
            isYamlOpen={isYamlOpen}
            setIsYamlOpen={setIsYamlOpen}
            yamlContent={yamlContent}
            colorMode={colorMode}
            isScenarioOpen={isScenarioOpen}
            setIsScenarioOpen={setIsScenarioOpen}
            contextMenu={contextMenu}
            setContextMenu={setContextMenu}
            handleExport={handleExport}
            onDeleteSelected={() => deleteNodes(nodes.filter((n) => n.selected))}
            isAboutDialogOpen={isAboutDialogOpen}
            setIsAboutDialogOpen={setIsAboutDialogOpen}
            isSettingsOpen={isSettingsOpen}
            setIsSettingsOpen={setIsSettingsOpen}
            settingsInitialTab={settingsInitialTab}
            isSaveModalOpen={isSaveModalOpen}
            setIsSaveModalOpen={setIsSaveModalOpen}
            isFileBackstageOpen={isFileBackstageOpen}
            setIsFileBackstageOpen={setIsFileBackstageOpen}
            handleExportFile={handleExportFile}
            handleImportFile={handleImportFile}
          />

          <AppAttachmentModals attachments={attachmentHandlers} />

          <AppResourceModals
            isInternetProfileModalOpen={isInternetProfileModalOpen}
            internetProfileNode={internetProfileNode}
            activeOverviewModal={activeOverviewModal}
            setActiveOverviewModal={setActiveOverviewModal}
            isProjectOpen={isProjectOpen}
            isResourceManagerOpen={isResourceManagerOpen}
            resourceManagerTargetImage={resourceManagerTargetImage}
            setIsProjectOpen={setIsProjectOpen}
            setResourceManagerOpen={setResourceManagerOpen}
            isTerminalDetached={isTerminalDetached}
            terminalSync={terminalSync}
          />
        </main>

        {isRightSidebarVisible && !isRightSidebarDetached && <RightSidebar onExportYaml={handleExport} />}
      </div>

      {defaultContextMenu && (
        <SidebarContextMenu
          x={defaultContextMenu.x}
          y={defaultContextMenu.y}
          colorMode={colorMode}
          toggleColorMode={useFlowStore.getState().toggleColorMode}
          onCloseContextMenu={() => setDefaultContextMenu(null)}
          testId="global-default-context-menu"
          changeThemeTestId="global-change-theme"
          closeTestId="global-close"
        />
      )}
    </div>
  );
}
