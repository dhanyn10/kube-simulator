import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { K8sResourceType } from '@/types';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { SidebarContextMenu, useSidebarContextMenu } from '@/features/ui/SidebarContextMenu';
import {
  SIDEBAR_SECTIONS,
  toggleSidebarAccordionSection,
  filterSidebarItems,
  executeSidebarAddNode,
  handleSidebarDragStart,
  handleSidebarDragEnd,
} from './sidebarHelpers';
import { useSidebarSync } from '@/hooks/useSidebarSync';
import { DETACHED_MODAL_REQUESTS, SIDEBAR_ITEMS } from './sidebarItems';
import { SidebarSection } from './SidebarSection';
import { SidebarHeader } from './SidebarHeader';

export { DETACHED_MODAL_REQUESTS } from './sidebarItems';

interface SidebarProps {
  readonly onAddNode: (type: K8sResourceType, position?: { x: number; y: number }) => void;
  readonly isDetached?: boolean;
}

/**
 * Main-window Components sidebar: renders draggable component items, section accordions
 * (searchable + expandable), and the detached/attached context menu; handles add-node
 * requests (modal requests for detached targets) via `DETACHED_MODAL_REQUESTS`.
 *
 * @param props - `SidebarProps` (onAddNode, isDetached?).
 * @returns Sidebar JSX.
 */
export const Sidebar = ({ onAddNode, isDetached = false }: SidebarProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const toggleColorMode = useFlowStore((state) => state.toggleColorMode);
  const isTerminalOpen = useFlowStore((state) => state.isTerminalOpen);
  const isTerminalDetached = useFlowStore((state) => state.isTerminalDetached);
  const setSidebarVisible = useFlowStore((state) => state.setSidebarVisible);
  const setSidebarDetached = useFlowStore((state) => state.setSidebarDetached);
  const setDraggingSidebarItem = useFlowStore((state) => state.setDraggingSidebarItem);
  const setKubeIamModalOpen = useFlowStore((state) => state.setKubeIamModalOpen);
  const { contextMenu, handleContextMenu, closeContextMenu } = useSidebarContextMenu();

  const { broadcastModalRequest } = useSidebarSync();

  const handleDetachSidebar = () => {
    setSidebarDetached(true);
    void getBackendGateway().openSidebarWindow('left');
  };
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'useful-resources': true,
    workloads: true,
    networking: false,
    configuration: false,
    scaling: false,
    others: false,
  });

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => toggleSidebarAccordionSection(prev, section));
  };

  const trimmedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredItems = filterSidebarItems(SIDEBAR_ITEMS, searchTerm);

  const nodes = useFlowStore((state) => state.nodes);
  const configuringNodeId = useFlowStore((state) => state.configuringNodeId);
  const setWorkerBudgetModalOpen = useFlowStore((state) => state.setWorkerBudgetModalOpen);
  const setRoleModalTargetNode = useFlowStore((state) => state.setRoleModalTargetNode);
  const setActiveOverviewModal = useFlowStore((state) => state.setActiveOverviewModal);
  const setConfigMapModalTargetNode = useFlowStore((state) => state.setConfigMapModalTargetNode);
  const setSecretModalTargetNode = useFlowStore((state) => state.setSecretModalTargetNode);
  const setResourceLimitModalTargetNode = useFlowStore((state) => state.setResourceLimitModalTargetNode);
  const setHpaModalTargetNode = useFlowStore((state) => state.setHpaModalTargetNode);
  const setVpaModalTargetNode = useFlowStore((state) => state.setVpaModalTargetNode);
  const addLog = useFlowStore((state) => state.addLog);

  const handleAddNode = (type: K8sResourceType) => {
    if (isDetached) {
      const modalId = DETACHED_MODAL_REQUESTS[type];
      if (modalId) {
        broadcastModalRequest(modalId);
      } else {
        onAddNode(type);
      }
      return;
    }
    executeSidebarAddNode(type, onAddNode, {
      nodes,
      configuringNodeId,
      setKubeIamModalOpen,
      setWorkerBudgetModalOpen,
      setActiveOverviewModal,
      setConfigMapModalTargetNode,
      setSecretModalTargetNode,
      setRoleModalTargetNode,
      setResourceLimitModalTargetNode,
      setHpaModalTargetNode,
      setVpaModalTargetNode,
      addLog,
    });
  };

  const onDragStart = (event: React.DragEvent, nodeType: K8sResourceType) => {
    handleSidebarDragStart(event, nodeType, setDraggingSidebarItem);
  };

  const onDragEnd = () => {
    handleSidebarDragEnd(setDraggingSidebarItem);
  };

  return (
    <div
      id="sidebar-components"
      onContextMenu={handleContextMenu}
      className={classNames(
        "sidebar-container relative transition-all duration-300",
        isDetached ? "w-full h-full border-0" : "w-64 border-r",
        colorMode === 'dark' ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200",
        !isDetached && (isTerminalOpen && !isTerminalDetached ? "h-[calc(100vh-2.5rem-16rem)]" : "h-[calc(100vh-2.5rem)]")
      )}
    >
      {contextMenu && (
        <SidebarContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          colorMode={colorMode}
          toggleColorMode={toggleColorMode}
          onDetachSidebar={isDetached ? undefined : handleDetachSidebar}
          onCloseSidebar={() => setSidebarVisible(false)}
          onCloseContextMenu={closeContextMenu}
          testId="left-sidebar-context-menu"
          changeThemeTestId="left-sidebar-change-theme"
          detachTestId="left-sidebar-detach"
          closeTestId="left-sidebar-close"
        />
      )}
      <SidebarHeader
        colorMode={colorMode}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        isDetached={isDetached}
        onDetachSidebar={handleDetachSidebar}
      />

      <div className="sidebar-content-scroll custom-scrollbar">
        {SIDEBAR_SECTIONS.map((section) => {
          const sectionItems = filteredItems.filter((i) => section.filter(i.type));
          const isExpanded = trimmedSearchTerm !== '' ? sectionItems.length > 0 : Boolean(expandedSections[section.id]);

          return (
            <SidebarSection
              key={section.id}
              title={section.title}
              items={sectionItems}
              isExpanded={isExpanded}
              onToggle={() => toggleSection(section.id)}
              onAddNode={handleAddNode}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              colorMode={colorMode}
            />
          );
        })}

        {filteredItems.length === 0 && (
          <div className={classNames("text-center py-8", colorMode === 'dark' ? "text-slate-600" : "text-slate-400")}>
            <Search size={24} className="mx-auto mb-2 opacity-20" />
            <p className="text-[10px] font-medium">No elements found</p>
          </div>
        )}
      </div>
    </div>
  );
};
