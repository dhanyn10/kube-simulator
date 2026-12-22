import React, { useState } from 'react';
import { Box, Layers, Network, Folder, Search, Globe, ChevronDown, ChevronRight, Database, HardDrive, Settings, Lock, ShieldCheck, UserCheck, Cpu, Route, Gauge, ExternalLink } from 'lucide-react';
import { ArrowsFromAxisHorizontalIcon, ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { K8sResourceType } from '@/types';
import { cn } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import { SidebarContextMenu, useSidebarContextMenu } from '@/features/ui/SidebarContextMenu';
import {
  ITEM_STYLES,
  SIDEBAR_SECTIONS,
  toggleSidebarAccordionSection,
  filterSidebarItems,
  executeSidebarAddNode,
  handleSidebarDragStart,
  handleSidebarDragEnd,
} from './sidebarHelpers';
import { useSidebarSync } from '@/hooks/useSidebarSync';

interface SidebarProps {
  readonly onAddNode: (type: K8sResourceType, position?: { x: number; y: number }) => void;
  readonly isDetached?: boolean;
}

const SidebarSection = ({ 
  title, 
  items, 
  isExpanded, 
  onToggle, 
  onAddNode, 
  onDragStart, 
  onDragEnd, 
  colorMode 
}: { 
  readonly title: string;
  readonly items: any[];
  readonly isExpanded: boolean;
  readonly onToggle: () => void;
  readonly onAddNode: (type: K8sResourceType) => void;
  readonly onDragStart: (event: React.DragEvent, type: K8sResourceType) => void;
  readonly onDragEnd: () => void;
  readonly colorMode: string;
}) => {
  if (items.length === 0) return null;

  return (
    <section>
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          "sidebar-section-toggle-btn",
          colorMode === 'dark' ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-600"
        )}
      >
        {title}
        {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      <div className={cn(
        "grid gap-2 mt-1 overflow-hidden transition-all", 
        isExpanded ? "max-h-[500px] opacity-100 visible" : "max-h-0 opacity-0 invisible"
      )}>
        {items.map(({ type, icon: Icon, label, desc }) => {
          const style = ITEM_STYLES[type] || ITEM_STYLES.Namespace;
          const isNonDraggable = type === 'IAM' || type === 'Worker';

          return (
            <button
              type="button"
              key={type}
              id={`sidebar-item-${type}`}
              onClick={() => onAddNode(type)}
              onDragStart={(event) => {
                if (isNonDraggable) {
                  event.preventDefault();
                  onAddNode(type);
                } else {
                  onDragStart(event, type);
                }
              }}
              onDragEnd={onDragEnd}
              draggable={!isNonDraggable}
              className={cn(
                "sidebar-item-card group",
                colorMode === 'dark' ? "bg-slate-800 border-slate-700 hover:bg-slate-700/50" : "bg-white border-slate-200 hover:bg-slate-50",
                style.border
              )}
            >
              <div className={cn(
                "p-1.5 rounded transition-colors",
                colorMode === 'dark' ? "bg-slate-900/50" : "bg-slate-100",
                style.text
              )}>
                <Icon size={16} />
              </div>
              <div className="text-left overflow-hidden">
                <div className={cn("text-xs font-semibold", colorMode === 'dark' ? "text-slate-200" : "text-slate-800")}>
                  {label}
                </div>
                <div className={cn("text-[9px] font-medium truncate", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>
                  {desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

const DETACHED_MODAL_REQUESTS: Partial<Record<K8sResourceType, string>> = {
  IAM: 'KUBE_IAM',
  Worker: 'WORKER_BUDGET',
  ConfigMap: 'CONFIG_MAP_LIST',
  Secret: 'SECRET_LIST',
  HPA: 'HPA_LIST',
  VPA: 'VPA_LIST',
  ResourceLimit: 'RESOURCE_LIMIT_LIST',
};

export { DETACHED_MODAL_REQUESTS };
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

  const items: { type: K8sResourceType; icon: any; label: string; desc: string }[] = [
    { type: 'IAM', icon: UserCheck, label: 'Kube IAM', desc: 'IAM User Management' },
    { type: 'Worker', icon: Cpu, label: 'Worker Nodes', desc: 'Hardware & Scaling' },
    { type: 'Pod', icon: Box, label: 'Pod', desc: 'Atomic unit of K8s' },
    { type: 'Service', icon: Network, label: 'Service', desc: 'Network endpoint' },
    { type: 'Deployment', icon: Layers, label: 'Deployment', desc: 'Pod controller' },
    { type: 'StatefulSet', icon: Database, label: 'StatefulSet', desc: 'Stateful Pod Controller' },
    { type: 'Namespace', icon: Folder, label: 'Namespace', desc: 'Virtual cluster' },
    { type: 'Internet', icon: Globe, label: 'Internet', desc: 'External Component' },
    { type: 'Ingress', icon: Route, label: 'Ingress', desc: 'External Access' },
    { type: 'HPA', icon: ArrowsFromAxisHorizontalIcon, label: 'HPA', desc: 'Auto-scaling' },
    { type: 'VPA', icon: ArrowsFromAxisVerticalIcon, label: 'VPA', desc: 'Vertical auto-scaling' },
    { type: 'ResourceLimit', icon: Gauge, label: 'Resource Limit', desc: 'Limits & Requests' },
    { type: 'PVC', icon: HardDrive, label: 'PVC', desc: 'Storage Claim' },
    { type: 'Role', icon: ShieldCheck, label: 'Role', desc: 'RBAC Access Role' },
    { type: 'ConfigMap', icon: Settings, label: 'ConfigMap', desc: 'General Config' },
    { type: 'Secret', icon: Lock, label: 'Secret', desc: 'Sensitive Data' },
  ];

  const trimmedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredItems = filterSidebarItems(items, searchTerm);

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
      className={cn(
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
      <div className={cn("sidebar-header-area", colorMode === 'dark' ? "border-slate-800" : "border-slate-200")}>
        <div className="flex items-center justify-between">
          <p className={cn("text-[10px] font-bold uppercase tracking-widest", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>
            Components
          </p>
          {!isDetached && (
            <button
              type="button"
              data-testid="left-sidebar-detach-btn"
              onClick={handleDetachSidebar}
              title="Detach Components Window"
              aria-label="Detach Components Window"
              className={cn(
                "p-1 rounded transition-colors text-slate-400 hover:text-slate-200",
                colorMode === 'dark' ? "hover:bg-slate-800" : "hover:bg-slate-100 hover:text-slate-700"
              )}
            >
              <ExternalLink size={12} />
            </button>
          )}
        </div>
        <div className="relative">
          <Search className={cn("search-input-icon-sm", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")} size={12} />
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={cn(
              "sidebar-search-input",
              colorMode === 'dark' ? "bg-slate-950 border-slate-800 text-slate-200 placeholder:text-slate-600 focus:border-blue-500/50" : "bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-400"
            )}
          />
        </div>
      </div>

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
          <div className={cn("text-center py-8", colorMode === 'dark' ? "text-slate-600" : "text-slate-400")}>
            <Search size={24} className="mx-auto mb-2 opacity-20" />
            <p className="text-[10px] font-medium">No elements found</p>
          </div>
        )}
      </div>
    </div>
  );
};
