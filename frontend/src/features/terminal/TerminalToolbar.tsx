import React, { memo, useState } from 'react';
import type { Node } from '@xyflow/react';
import { Terminal } from 'lucide-react';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { TerminalContextMenu } from './TerminalContextMenu';
import { TerminalResourceSelect } from './components/TerminalResourceSelect';
import { TerminalAuthSelector } from './components/TerminalAuthSelector';
import { TerminalSearchFilter } from './components/TerminalSearchFilter';
import { TerminalToolbarActions } from './components/TerminalToolbarActions';

interface TerminalToolbarProps {
  terminalActiveTab: 'activity' | 'logs';
  setTerminalActiveTab: (tab: 'activity' | 'logs') => void;
  activityTabClass: string;
  logsTabClass: string;
  loggableResources: Node[];
  terminalSelectedResourceId: string | null;
  setTerminalSelectedResourceId: (id: string | null) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  handleExportLogs: () => void;
  clearTerminalLogs: () => void;
  setTerminalOpen: (open: boolean) => void;
  onDetachTerminal?: () => void;
  onAttachTerminal?: () => void;
  colorMode: 'dark' | 'light';
  showAuth?: boolean;
  setShowAuth?: (show: boolean) => void;
  showFilterLogs?: boolean;
  setShowFilterLogs?: (show: boolean) => void;
  showExportLogs?: boolean;
  setShowExportLogs?: (show: boolean) => void;
  onContextMenu?: (event: React.MouseEvent) => void;
}

/** Prefers an explicit prop, then the store value, then a visible default. */
const resolveVisibility = (propValue: boolean | undefined, storeValue: boolean | undefined): boolean =>
  propValue ?? storeValue ?? true;

export const TerminalToolbar = memo(({
  terminalActiveTab,
  setTerminalActiveTab,
  activityTabClass,
  logsTabClass,
  loggableResources,
  terminalSelectedResourceId,
  setTerminalSelectedResourceId,
  searchQuery,
  setSearchQuery,
  handleExportLogs,
  clearTerminalLogs,
  setTerminalOpen,
  onDetachTerminal,
  onAttachTerminal,
  colorMode,
  showAuth: propShowAuth,
  setShowAuth: propSetShowAuth,
  showFilterLogs: propShowFilterLogs,
  setShowFilterLogs: propSetShowFilterLogs,
  showExportLogs: propShowExportLogs,
  setShowExportLogs: propSetShowExportLogs,
  onContextMenu: propOnContextMenu,
}: TerminalToolbarProps) => {
  const isDark = colorMode === 'dark';
  const activeIdentity = useFlowStore((state) => state.activeIdentity);
  const setActiveIdentity = useFlowStore((state) => state.setActiveIdentity);
  const setKubeIamModalOpen = useFlowStore((state) => state.setKubeIamModalOpen);
  const iamUsers = useFlowStore((state) => state.iamUsers);

  const [internalContextMenu, setInternalContextMenu] = useState<{ x: number; y: number } | null>(null);

  const storeShowAuth = useFlowStore((state) => state.terminalShowAuth);
  const setStoreShowAuth = useFlowStore((state) => state.setTerminalShowAuth);
  const showAuth = resolveVisibility(propShowAuth, storeShowAuth);
  const toggleAuth = () => {
    const next = !showAuth;
    propSetShowAuth?.(next);
    setStoreShowAuth?.(next);
  };

  const storeShowFilterLogs = useFlowStore((state) => state.terminalShowFilterLogs);
  const setStoreShowFilterLogs = useFlowStore((state) => state.setTerminalShowFilterLogs);
  const showFilterLogs = resolveVisibility(propShowFilterLogs, storeShowFilterLogs);
  const toggleFilterLogs = () => {
    const next = !showFilterLogs;
    propSetShowFilterLogs?.(next);
    setStoreShowFilterLogs?.(next);
  };

  const storeShowExportLogs = useFlowStore((state) => state.terminalShowExportLogs);
  const setStoreShowExportLogs = useFlowStore((state) => state.setTerminalShowExportLogs);
  const showExportLogs = resolveVisibility(propShowExportLogs, storeShowExportLogs);
  const toggleExportLogs = () => {
    const next = !showExportLogs;
    propSetShowExportLogs?.(next);
    setStoreShowExportLogs?.(next);
  };

  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (propOnContextMenu) {
      propOnContextMenu(event);
    } else {
      setInternalContextMenu({ x: event.clientX, y: event.clientY });
    }
  };

  const toolbarClass = classNames(
    "terminal-toolbar",
    isDark ? "border-slate-800 bg-slate-950/60 text-slate-400" : "border-slate-200 bg-slate-50/80 text-slate-600"
  );
  const titleClass = classNames(
    "flex items-center text-xs font-bold uppercase tracking-widest",
    isDark ? "text-slate-400" : "text-slate-500"
  );
  const dividerClass = classNames("h-4 w-px", isDark ? "bg-slate-800" : "bg-slate-200");

  return (
    <div onContextMenu={handleContextMenu} className={toolbarClass}>
      <div className="flex items-center gap-4 h-full">
        <div className={titleClass}>
          <Terminal size={13} className="text-blue-500" />
        </div>

        <div className={dividerClass} />

        {/* Tabs */}
        <div className="flex items-center gap-1 h-full text-[11px] font-bold uppercase tracking-wider">
          <button
            type="button"
            onClick={() => setTerminalActiveTab('activity')}
            className={classNames("h-full px-2.5 transition-colors border-b-2", activityTabClass)}
          >
            Activity
          </button>
          <button
            type="button"
            onClick={() => setTerminalActiveTab('logs')}
            className={classNames("h-full px-2.5 transition-colors border-b-2", logsTabClass)}
          >
            Logs
          </button>
        </div>
      </div>

      {/* Right side controls */}
      <div className="flex items-center gap-3">
        {terminalActiveTab === 'logs' && loggableResources.length > 0 && (
          <TerminalResourceSelect
            loggableResources={loggableResources}
            terminalSelectedResourceId={terminalSelectedResourceId}
            setTerminalSelectedResourceId={setTerminalSelectedResourceId}
            isDark={isDark}
          />
        )}

        {/* Active Identity Selector */}
        {showAuth && (
          <>
            <TerminalAuthSelector
              isDark={isDark}
              activeIdentity={activeIdentity}
              iamUsers={iamUsers}
              setActiveIdentity={setActiveIdentity}
              setKubeIamModalOpen={setKubeIamModalOpen}
            />
            <div className={dividerClass} />
          </>
        )}

        {/* Search Bar */}
        {showFilterLogs && (
          <>
            <TerminalSearchFilter
              isDark={isDark}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
            />
            <div className={dividerClass} />
          </>
        )}

        {/* Action buttons */}
        <TerminalToolbarActions
          isDark={isDark}
          showExportLogs={showExportLogs}
          handleExportLogs={handleExportLogs}
          clearTerminalLogs={clearTerminalLogs}
          setTerminalOpen={setTerminalOpen}
          onDetachTerminal={onDetachTerminal}
          onAttachTerminal={onAttachTerminal}
        />
      </div>

      {internalContextMenu && (
        <TerminalContextMenu
          x={internalContextMenu.x}
          y={internalContextMenu.y}
          colorMode={colorMode}
          onClose={() => setInternalContextMenu(null)}
          showAuth={showAuth}
          onToggleAuth={toggleAuth}
          showFilterLogs={showFilterLogs}
          onToggleFilterLogs={toggleFilterLogs}
          showExportLogs={showExportLogs}
          onToggleExportLogs={toggleExportLogs}
          onDetachTerminal={onDetachTerminal}
        />
      )}
    </div>
  );
});
TerminalToolbar.displayName = 'TerminalToolbar';
