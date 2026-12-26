import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { getBackendGateway } from '@/gateway';
import type { TerminalSyncActions } from './useTerminalSync';
import { useCommandDecorations } from './useCommandDecorations';
import { useTerminalCommandSubmit } from './useTerminalCommandSubmit';
import { useTerminalAutocomplete } from './hooks/useTerminalAutocomplete';
import { useTerminalExport } from './hooks/useTerminalExport';
import { useTerminalLogs, getTabClass } from './useTerminalLogs';
import { useTerminalScroll } from './useTerminalScroll';
import { TerminalToolbar } from './TerminalToolbar';
import { TerminalContextMenu } from './TerminalContextMenu';
import { TerminalPanelLogsArea } from './TerminalPanelLogsArea';
import { TerminalPanelFooter } from './TerminalPanelFooter';

const EMPTY_LOG_LINES: string[] = [];

/** Props for rendering the terminal panel in the canvas drawer or a detached window. */
export interface TerminalPanelProps {
  /** Renders the panel inside a detached terminal window instead of the canvas drawer. */
  isDetached?: boolean;
  /** Cross-window actions supplied by the main window's terminal sync hook. */
  syncActions?: TerminalSyncActions;
  /** Requests re-attachment from a detached window. */
  onAttachTerminal?: () => void;
}

/**
 * TerminalPanel renders the interactive Kubernetes Console (Kube Terminal) drawer panel.
 * It provides mock CLI execution, auto-completing suggestion menus, and live stdout log streaming.
 *
 * @returns Renderable React component for the terminal panel or null if closed.
 */
export const TerminalPanelContent = ({ isDetached = false, syncActions, onAttachTerminal }: TerminalPanelProps) => {
  const isTerminalOpen = useFlowStore((state) => state.isTerminalOpen);
  const setTerminalOpen = useFlowStore((state) => state.setTerminalOpen);
  const setTerminalDetached = useFlowStore((state) => state.setTerminalDetached);
  const terminalActiveTab = useFlowStore((state) => state.terminalActiveTab);
  const setTerminalActiveTab = useFlowStore((state) => state.setTerminalActiveTab);
  const terminalSelectedResourceId = useFlowStore((state) => state.terminalSelectedResourceId);
  const setTerminalSelectedResourceId = useFlowStore((state) => state.setTerminalSelectedResourceId);
  const terminalLogs = useFlowStore((state) => state.terminalLogs);
  const activityLogs = useFlowStore((state) => state.activityLogs);
  const clearTerminalLogs = useFlowStore((state) => state.clearTerminalLogs);
  const terminalCommandHistory = useFlowStore((state) => state.terminalCommandHistory);
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const startSimulation = useFlowStore((state) => state.startSimulation);
  const nodes = useFlowStore((state) => state.nodes);
  const colorMode = useFlowStore((state) => state.colorMode);
  const terminalShowAuth = useFlowStore((state) => state.terminalShowAuth);
  const setTerminalShowAuth = useFlowStore((state) => state.setTerminalShowAuth);
  const terminalShowFilterLogs = useFlowStore((state) => state.terminalShowFilterLogs);
  const setTerminalShowFilterLogs = useFlowStore((state) => state.setTerminalShowFilterLogs);
  const terminalShowExportLogs = useFlowStore((state) => state.terminalShowExportLogs);
  const setTerminalShowExportLogs = useFlowStore((state) => state.setTerminalShowExportLogs);

  const [terminalContextMenu, setTerminalContextMenu] = useState<{ x: number; y: number } | null>(null);

  const handleTerminalContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setTerminalContextMenu({ x: event.clientX, y: event.clientY });
  }, []);

  const [searchQuery, setSearchQuery] = useState('');

  const {
    commandInput,
    setCommandInput,
    commandHistory,
    historyIndex,
    setHistoryIndex,
    processCommandSubmit,
  } = useTerminalCommandSubmit(
    nodes,
    isSimulating,
    clearTerminalLogs,
    setTerminalSelectedResourceId,
    setTerminalActiveTab,
    isDetached ? syncActions?.broadcastTerminalCommand : undefined
  );

  useEffect(() => {
    const handleInsertCommand = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      if (customEvent.detail) {
        setCommandInput(customEvent.detail);
      }
    };
    globalThis.addEventListener('terminal-insert-command', handleInsertCommand);
    return () => globalThis.removeEventListener('terminal-insert-command', handleInsertCommand);
  }, [setCommandInput]);

  const PAGE_SIZE = 25;

  const {
    currentPage,
    setCurrentPage,
    loggableResources,
    activeLogs,
    filteredLogs,
    totalPages,
    paginatedLogs,
  } = useTerminalLogs({
    terminalActiveTab,
    terminalSelectedResourceId,
    setTerminalSelectedResourceId,
    nodes,
    activityLogs,
    terminalLogs,
    searchQuery,
    pageSize: PAGE_SIZE,
  });

  const {
    contentAreaRef,
    terminalEndRef,
    isAutoscroll,
    handleToggleAutoscroll,
    handleScroll,
  } = useTerminalScroll(
    isTerminalOpen,
    terminalActiveTab,
    currentPage,
    totalPages,
    filteredLogs
  );

  const { decorations, registerLine, scrollToCommand } = useCommandDecorations(
    terminalActiveTab === 'activity' ? filteredLogs : EMPTY_LOG_LINES,
    contentAreaRef,
    terminalCommandHistory
  );

  /** Exports the currently active log lines to a client-side file download. */
  const handleExportLogs = useTerminalExport();

  const isAdminAuthenticated = useFlowStore((state) => state.isAdminAuthenticated);
  const isAwaitingAdminPassword = useFlowStore((state) => state.isAwaitingAdminPassword);

  const {
    suggestions,
    isDropdownOpen,
    selectedIndex,
    selectedSubIndex,
    hasSuggestionFocus,
    commandInputRef,
    footerRef,
    handleInputChange,
    handleKeyDown,
    handleSelectSuggestion,
    handleCommandSubmit,
    hoverSuggestion,
  } = useTerminalAutocomplete({
    commandInput,
    setCommandInput,
    commandHistory,
    historyIndex,
    setHistoryIndex,
    processCommandSubmit,
    nodes,
    isAdminAuthenticated,
    isAwaitingAdminPassword,
  });

  const activityTabClass = useMemo(() => getTabClass('activity', terminalActiveTab, colorMode), [terminalActiveTab, colorMode]);
  const logsTabClass = useMemo(() => getTabClass('logs', terminalActiveTab, colorMode), [terminalActiveTab, colorMode]);

  /** Clears logs in the owning window when detached. */
  const handleClearTerminalLogs = useCallback(() => {
    if (isDetached) {
      syncActions?.broadcastTerminalClear();
      return;
    }
    clearTerminalLogs();
  }, [isDetached, syncActions, clearTerminalLogs]);

  /** Opens a separate terminal window from the main canvas. */
  const handleDetachTerminal = useCallback(() => {
    setTerminalDetached(true);
    void getBackendGateway().openTerminalWindow();
  }, [setTerminalDetached]);

  if (!isTerminalOpen && !isDetached) {
    return null;
  }

  const showFooter = (terminalActiveTab === 'logs' && filteredLogs.length > 0) || terminalActiveTab === 'activity';

  return (
    <div
      data-testid="terminal-container"
      onContextMenu={handleTerminalContextMenu}
      className={classNames(
        "terminal-panel-container",
        isDetached && "terminal-panel-container-detached",
        colorMode === 'dark'
          ? "bg-slate-950/95 border-slate-800 text-slate-200"
          : "bg-white/95 border-slate-200 text-slate-800"
      )}
    >
      <TerminalToolbar
        onContextMenu={handleTerminalContextMenu}
        terminalActiveTab={terminalActiveTab}
        setTerminalActiveTab={setTerminalActiveTab}
        activityTabClass={activityTabClass}
        logsTabClass={logsTabClass}
        loggableResources={loggableResources}
        terminalSelectedResourceId={terminalSelectedResourceId}
        setTerminalSelectedResourceId={setTerminalSelectedResourceId}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        handleExportLogs={handleExportLogs}
        clearTerminalLogs={handleClearTerminalLogs}
        setTerminalOpen={setTerminalOpen}
        onDetachTerminal={isDetached ? undefined : handleDetachTerminal}
        onAttachTerminal={isDetached ? onAttachTerminal : undefined}
        colorMode={colorMode}
      />

      {/* Terminal logs content */}
      <TerminalPanelLogsArea
        terminalActiveTab={terminalActiveTab}
        colorMode={colorMode}
        decorations={decorations}
        contentAreaRef={contentAreaRef}
        terminalEndRef={terminalEndRef}
        handleScroll={handleScroll}
        scrollToCommand={scrollToCommand}
        logBodyProps={{
          isSimulating,
          terminalActiveTab,
          activeLogs,
          loggableResources,
          paginatedLogs,
          searchQuery,
          colorMode,
          startSimulation,
          currentPage,
          pageSize: PAGE_SIZE,
          registerLineRef: registerLine,
        }}
      />

      {/* Fixed bottom footer for pagination and input form */}
      {showFooter && (
        <TerminalPanelFooter
          terminalActiveTab={terminalActiveTab}
          colorMode={colorMode}
          footerRef={footerRef}
          pagination={{
            filteredLogsLength: filteredLogs.length,
            currentPage,
            pageSize: PAGE_SIZE,
            totalPages,
            colorMode,
            setCurrentPage,
            isAutoscroll,
            onToggleAutoscroll: handleToggleAutoscroll,
          }}
          commandForm={{
            onSubmit: handleCommandSubmit,
            commandInput,
            onInputChange: handleInputChange,
            onKeyDown: handleKeyDown,
            colorMode,
            isAutoscroll,
            onToggleAutoscroll: handleToggleAutoscroll,
            suggestions,
            isDropdownOpen,
            selectedIndex,
            selectedSubIndex,
            hasActiveSelection: hasSuggestionFocus,
            onSelectSuggestion: handleSelectSuggestion,
            onHoverIndex: hoverSuggestion,
            inputRef: commandInputRef,
          }}
        />
      )}
      {terminalContextMenu && (
        <TerminalContextMenu
          x={terminalContextMenu.x}
          y={terminalContextMenu.y}
          colorMode={colorMode}
          onClose={() => setTerminalContextMenu(null)}
          showAuth={terminalShowAuth}
          onToggleAuth={() => setTerminalShowAuth(!terminalShowAuth)}
          showFilterLogs={terminalShowFilterLogs}
          onToggleFilterLogs={() => setTerminalShowFilterLogs(!terminalShowFilterLogs)}
          showExportLogs={terminalShowExportLogs}
          onToggleExportLogs={() => setTerminalShowExportLogs(!terminalShowExportLogs)}
          onDetachTerminal={isDetached ? undefined : handleDetachTerminal}
        />
      )}
    </div>
  );
};
