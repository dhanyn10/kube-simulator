import { useState, useEffect } from 'react';
import {
  ReactFlow,
  Background,
  Panel,
  BackgroundVariant,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { logger } from '@/features/logging/logger';
import { Sidebar, RightSidebar, FileBackstageView, CanvasControlsPanel, CanvasMiniMap, AlignmentGuideOverlay, DetachedLeftSidebar, DetachedRightSidebar, SaveModal, getFinalCanvasBgColor, isAnyModalOverlayOpen } from '@/features/layout';
import { useSidebarSync } from '@/hooks/useSidebarSync';
import { InternetProfileModal } from '@/features/config';
import { TerminalPanel, DetachedTerminal, useTerminalSync } from '@/features/terminal';
import { MenuBar } from '@/features/menubar';
import { ContextMenu, SidebarContextMenu, useGlobalContextMenu } from '@/features/ui';
import { DetachedMonitoring, LogToast, useSimulationSync } from '@/features/monitoring';
import { YamlModal } from '@/features/manifest';
import { KubeIAMModal, RoleModal } from '@/features/iam';
import {
  ScenarioModal,
  LogModal,
  AboutDialog,
  SettingsModal,
  ConfigMapModal,
  SecretModal,
  HPAModal,
  VPAModal,
  ResourceLimitModal,
  WorkerBudgetModal,
  TerminalCommandTreeModal,
  AttachedResourceOverviewModal,
  ResourceManager,
} from '@/features/modals';
import {
  PodNode,
  ServiceNode,
  DeploymentNode,
  ConfigMapNode,
  SecretNode,
  InternetNode,
  NamespaceNode,
  IngressNode,
  HPANode,
  VPANode,
  ResourceLimitNode,
  PVCNode,
  ReplicaSetNode,
  RoleNode,
  useCanvasNodes,
} from '@/features/nodes';
import { CustomEdge } from '@/features/edges';
import { cn } from './lib/utils';
import { useFlowStore, flushAutosave } from './store';
import { useHistory } from './hooks/useHistory';
import { useDropHandler } from './hooks/useDropHandler';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useCanvasNavigation } from './hooks/useCanvasNavigation';
import { useFileSystem } from './hooks/useFileSystem';
import { useThemeSync } from './hooks/useThemeSync';
import { useCanvasHandlers } from './hooks/useCanvasHandlers';
import { useAppInit, useAttachmentHandlers } from './hooks/useAppHelpers';

import { getBackendGateway } from './gateway';

const nodeTypes = {
  Pod: PodNode,
  Service: ServiceNode,
  Deployment: DeploymentNode,
  StatefulSet: DeploymentNode,
  Internet: InternetNode,
  Namespace: NamespaceNode,
  Ingress: IngressNode,
  HPA: HPANode,
  VPA: VPANode,
  ResourceLimit: ResourceLimitNode,
  PVC: PVCNode,
  ConfigMap: ConfigMapNode,
  Secret: SecretNode,
  ReplicaSet: ReplicaSetNode,
  Role: RoleNode,
};

const edgeTypes = {
  custom: CustomEdge,
};

const defaultEdgeOptions = {
  type: 'custom',
  interactionWidth: 20,
  reconnectable: 'target' as const,
};

const getCanvasBackgroundVariant = (variant: string): BackgroundVariant => {
  if (variant === 'lines') return BackgroundVariant.Lines;
  if (variant === 'cross') return BackgroundVariant.Cross;
  return BackgroundVariant.Dots;
};

const getCanvasBackgroundSize = (variant: string): number => {
  if (variant === 'lines') return 1.5;
  if (variant === 'cross') return 6;
  return 2;
};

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

  useEffect(() => {
    logger.info('[App] Render mode:', mode || 'canvas');
  }, [mode]);

  if (typeof globalThis !== 'undefined') (globalThis as any).useFlowStore = useFlowStore;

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

  const isTerminalOpen = useFlowStore((state) => state.isTerminalOpen);
  const isMonitoringDashboardOpen = useFlowStore((state) => state.isMonitoringOpen);
  const isLogModalOpen = useFlowStore((state) => state.isLogModalOpen);
  const isKubeIamWizardOpen = useFlowStore((state) => state.isKubeIamModalOpen);
  const isWorkerBudgetModalOpen = useFlowStore((state) => state.isWorkerBudgetModalOpen);
  const isTerminalCommandTreeModalOpen = useFlowStore((state) => state.isTerminalCommandTreeModalOpen);
  const isInternetProfileModalOpen = useFlowStore((state) => state.isInternetProfileModalOpen);
  const internetProfileTargetId = useFlowStore((state) => state.internetProfileTargetId);
  const internetProfileNode = useFlowStore((state) =>
    internetProfileTargetId ? state.nodes.find((n) => n.id === internetProfileTargetId) : null
  );
  const isResourceManagerOpen = useFlowStore((state) => state.isResourceManagerOpen);
  const resourceManagerTargetImage = useFlowStore((state) => state.resourceManagerTargetImage);
  const setResourceManagerOpen = useFlowStore((state) => state.setResourceManagerOpen);

  const finalCanvasBgColor = getFinalCanvasBgColor(canvasBgColor, colorMode);
  const { defaultContextMenu, setDefaultContextMenu } = useGlobalContextMenu();

  useAppInit(isDetachedMode, loadSettingsJson, setGlobalEdgeColors, setSystemResources, setIsAboutDialogOpen);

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

  const {
    roleModalTargetNode,
    setRoleModalTargetNode,
    configMapModalTargetNode,
    setConfigMapModalTargetNode,
    secretModalTargetNode,
    setSecretModalTargetNode,
    hpaModalTargetNode,
    setHpaModalTargetNode,
    vpaModalTargetNode,
    setVpaModalTargetNode,
    resourceLimitModalTargetNode,
    setResourceLimitModalTargetNode,
    handleRoleSave,
    handleConfigMapSave,
    handleSecretSave,
    handleHpaSave,
    handleVpaSave,
    handleResourceLimitSave,
  } = useAttachmentHandlers();

  const isModalOverlayActive = isAnyModalOverlayOpen({
    isFileBackstageOpen,
    isProjectOpen: isProjectOpen || isResourceManagerOpen,
    isScenarioOpen,
    isAboutDialogOpen,
    isSettingsOpen,
    isSaveModalOpen,
    isYamlOpen,
    roleModalTargetNode,
    configMapModalTargetNode,
    secretModalTargetNode,
    hpaModalTargetNode,
    vpaModalTargetNode,
    resourceLimitModalTargetNode,
    isTerminalOpen: isTerminalOpen && !isTerminalDetached,
    isMonitoringDashboardOpen,
    isLogModalOpen,
    isKubeIamWizardOpen,
    isTerminalCommandTreeModalOpen,
    isWorkerBudgetModalOpen,
  });

  const isNavBlocked = isAnyModalOverlayOpen({
    isFileBackstageOpen,
    isProjectOpen: isProjectOpen || isResourceManagerOpen,
    isScenarioOpen,
    isAboutDialogOpen,
    isSettingsOpen,
    isSaveModalOpen,
    isYamlOpen,
    roleModalTargetNode,
    configMapModalTargetNode,
    secretModalTargetNode,
    hpaModalTargetNode,
    vpaModalTargetNode,
    resourceLimitModalTargetNode,
    isTerminalOpen: false,
    isMonitoringDashboardOpen: false,
    isLogModalOpen,
    isKubeIamWizardOpen,
    isTerminalCommandTreeModalOpen,
    isWorkerBudgetModalOpen,
  });

  useCanvasNavigation({ disabled: isNavBlocked });

  useEffect(() => {
    const handleDeleteKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete') return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable ||
          activeEl.closest('.modal-overlay'))
      ) {
        return;
      }
      const { nodes: currentNodes, configuringNodeId, deleteNodes: removeNodes } = useFlowStore.getState();
      let targetNodes = currentNodes.filter((n) => n.selected);
      if (targetNodes.length === 0 && configuringNodeId) {
        const activeNode = currentNodes.find((n) => n.id === configuringNodeId);
        if (activeNode) targetNodes = [activeNode];
      }
      if (targetNodes.length > 0) {
        e.preventDefault();
        removeNodes(targetNodes);
      }
    };
    globalThis.addEventListener('keydown', handleDeleteKey, true);
    return () => globalThis.removeEventListener('keydown', handleDeleteKey, true);
  }, []);

  const handleSave = async () => {
    flushAutosave();
    const { currentProject, nodes: currentNodes, edges: currentEdges, addLog } = useFlowStore.getState();
    if (currentProject && currentProject.id !== -1) {
      const content = JSON.stringify({ nodes: currentNodes, edges: currentEdges });
      const success = await getBackendGateway().updateProject(currentProject.id, content);
      if (success) {
        useFlowStore.setState({ lastSavedSnapshot: content });
        addLog('info', `Architecture "${currentProject.name}" saved successfully.`, 'System');
        return;
      }
    }
    setIsSaveModalOpen(true);
  };

  const handleNewArchitecture = () => {
    const { nodes: currentNodes, setNodes, setEdges } = useFlowStore.getState();
    if (currentNodes.length > 0) {
      const confirmNew = globalThis.confirm(
        'Create a new architecture? Any unsaved changes on the current canvas will be cleared.'
      );
      if (!confirmNew) return;
    }
    setNodes([]);
    setEdges([]);
    useFlowStore.setState({ currentProject: null, lastSavedSnapshot: '' });
  };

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

  if (isDetachedMode) {
    return <DetachedMonitoring />;
  }

  if (isDetachedLeftSidebar) {
    return <DetachedLeftSidebar />;
  }

  if (isDetachedRightSidebar) {
    return <DetachedRightSidebar />;
  }

  if (isDetachedTerminal) {
    return <DetachedTerminal syncActions={terminalSync} />;
  }

  return (
    <div
      className={cn(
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

        <main id="canvas-main" className="flex-1 relative">
          <ReactFlow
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
            deleteKeyCode={isModalOverlayActive ? null : 'Delete'}
            nodesFocusable={false}
            edgesFocusable={false}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={defaultEdgeOptions}
            defaultViewport={{ x: 0, y: 0, zoom: 1.0 }}
            minZoom={0.5}
            maxZoom={1.6}
            className="bg-transparent"
            colorMode={colorMode}
          >
            <Background
              color={finalCanvasBgColor}
              variant={getCanvasBackgroundVariant(canvasBgVariant)}
              gap={canvasGridSize}
              size={getCanvasBackgroundSize(canvasBgVariant)}
              style={{ opacity: canvasBgOpacity }}
            />

            <AlignmentGuideOverlay />
            <CanvasMiniMap />

            <CanvasControlsPanel />

            <Panel position="top-right" className="p-4 flex flex-col gap-3 items-end" />
          </ReactFlow>

          {isYamlOpen && (
            <YamlModal
              content={yamlContent}
              colorMode={colorMode}
              onClose={() => setIsYamlOpen(false)}
            />
          )}

          <ScenarioModal isOpen={isScenarioOpen} onClose={() => setIsScenarioOpen(false)} />

          {contextMenu && (
            <ContextMenu
              x={contextMenu.x}
              y={contextMenu.y}
              onClose={() => setContextMenu(null)}
              onInspect={handleExport}
              onDelete={() => deleteNodes(nodes.filter((n) => n.selected))}
            />
          )}

          <AboutDialog isOpen={isAboutDialogOpen} onClose={() => setIsAboutDialogOpen(false)} />

          <SettingsModal
            isOpen={isSettingsOpen}
            initialTab={settingsInitialTab}
            onClose={() => setIsSettingsOpen(false)}
          />

          <SaveModal
            isOpen={isSaveModalOpen}
            onClose={() => setIsSaveModalOpen(false)}
            onSaveAs={handleExportFile}
          />

          <FileBackstageView
            isOpen={isFileBackstageOpen}
            onClose={() => setIsFileBackstageOpen(false)}
            onSaveAs={handleExportFile}
            onImportFile={handleImportFile}
            onExportYaml={handleExport}
          />

          <RoleModal
            isOpen={roleModalTargetNode !== null}
            onClose={() => setRoleModalTargetNode(null)}
            targetNodeId={roleModalTargetNode?.id || null}
            targetNodeLabel={roleModalTargetNode?.label}
            initialRole={roleModalTargetNode?.initialItem}
            onSave={handleRoleSave}
          />

          <ConfigMapModal
            isOpen={configMapModalTargetNode !== null}
            onClose={() => setConfigMapModalTargetNode(null)}
            targetNodeId={configMapModalTargetNode?.id || null}
            targetNodeLabel={configMapModalTargetNode?.label}
            initialConfigMap={configMapModalTargetNode?.initialItem}
            initialViewMode={configMapModalTargetNode?.initialViewMode}
            onSave={handleConfigMapSave}
          />

          <SecretModal
            isOpen={secretModalTargetNode !== null}
            onClose={() => setSecretModalTargetNode(null)}
            targetNodeId={secretModalTargetNode?.id || null}
            targetNodeLabel={secretModalTargetNode?.label}
            initialSecret={secretModalTargetNode?.initialItem}
            initialViewMode={secretModalTargetNode?.initialViewMode}
            onSave={handleSecretSave}
          />

          <HPAModal
            isOpen={hpaModalTargetNode !== null}
            onClose={() => setHpaModalTargetNode(null)}
            targetNodeId={hpaModalTargetNode?.id || null}
            targetNodeLabel={hpaModalTargetNode?.label}
            initialHpa={hpaModalTargetNode?.initialItem}
            initialViewMode={hpaModalTargetNode?.initialViewMode}
            onSave={handleHpaSave}
          />

          <VPAModal
            isOpen={vpaModalTargetNode !== null}
            onClose={() => setVpaModalTargetNode(null)}
            targetNodeId={vpaModalTargetNode?.id || null}
            targetNodeLabel={vpaModalTargetNode?.label}
            initialVpa={vpaModalTargetNode?.initialItem}
            initialViewMode={vpaModalTargetNode?.initialViewMode}
            onSave={handleVpaSave}
          />

          <ResourceLimitModal
            isOpen={resourceLimitModalTargetNode !== null}
            onClose={() => setResourceLimitModalTargetNode(null)}
            targetNodeId={resourceLimitModalTargetNode?.id || null}
            targetNodeLabel={resourceLimitModalTargetNode?.label}
            initialResourceLimit={resourceLimitModalTargetNode?.initialItem}
            initialViewMode={resourceLimitModalTargetNode?.initialViewMode}
            onSave={handleResourceLimitSave}
          />

          <KubeIAMModal />
          <WorkerBudgetModal />

          <InternetProfileModal
            isOpen={isInternetProfileModalOpen}
            onClose={() => {
              useFlowStore.getState().setInternetProfileModalOpen(false);
              useFlowStore.getState().setInternetProfileTargetId(null);
            }}
            selectedNode={internetProfileNode}
            performUpdate={(updates: any) => {
              const id = useFlowStore.getState().internetProfileTargetId;
              if (id) useFlowStore.getState().updateNodeData(id, updates);
            }}
          />

          <AttachedResourceOverviewModal
            type={activeOverviewModal}
            onClose={() => setActiveOverviewModal(null)}
          />

          <TerminalCommandTreeModal />

          <ResourceManager
            isOpen={isProjectOpen || isResourceManagerOpen}
            targetImage={resourceManagerTargetImage}
            onClose={() => {
              setIsProjectOpen(false);
              setResourceManagerOpen(false);
            }}
          />

          <LogToast />
          <LogModal />
          {!isTerminalDetached && <TerminalPanel syncActions={terminalSync} />}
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
