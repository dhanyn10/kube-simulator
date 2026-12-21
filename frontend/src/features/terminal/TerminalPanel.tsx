import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useFlowStore } from '@/store';
import { cn } from '@/lib/utils';
import { getBackendGateway } from '@/gateway';
import type { TerminalSyncActions } from './useTerminalSync';
import { useCommandDecorations } from './useCommandDecorations';
import type { CommandDecoration } from './useCommandDecorations';
import { getAutocompleteSuggestions, getAutocompleteNodesSignature } from './terminalAutocomplete';
import type { SuggestionItem } from './terminalAutocomplete';
import { useTerminalCommandSubmit } from './useTerminalCommandSubmit';
import { handleTerminalKeyDown } from './terminalKeyDown';
import { useTerminalLogs, getTabClass } from './useTerminalLogs';
import { useTerminalScroll } from './useTerminalScroll';
import { generateLogFilename, exportLogFile } from './terminalLogUtils';
import { TerminalLogBody } from './TerminalLogBody';
import { TerminalPaginationBar } from './TerminalPaginationBar';
import { TerminalCommandForm } from './TerminalCommandForm';
import { TerminalToolbar } from './TerminalToolbar';
import { TerminalContextMenu } from './TerminalContextMenu';
import { CommandOverviewRuler } from './CommandOverviewRuler';

const EMPTY_LOG_LINES: string[] = [];
const EMPTY_COMMAND_DECORATIONS: CommandDecoration[] = [];
const EMPTY_SUGGESTIONS: SuggestionItem[] = [];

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
const TerminalPanelContent = ({ isDetached = false, syncActions, onAttachTerminal }: TerminalPanelProps) => {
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

  const handleTerminalContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setTerminalContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedSubIndex, setSelectedSubIndex] = useState(0);
  const [hasSuggestionFocus, setHasSuggestionFocus] = useState(false);
  const suppressAutocompleteRef = useRef(false);
  const commandInputRef = useRef<HTMLInputElement>(null);

  /** Marks a suggestion as actively focused by keyboard navigation. */
  const focusSuggestion = useCallback((index: number) => {
    setSelectedIndex(index);
    setHasSuggestionFocus(true);
  }, []);

  /** Previews a hovered suggestion without arming Enter acceptance. */
  const hoverSuggestion = useCallback((index: number) => {
    setSelectedIndex(index);
    setHasSuggestionFocus(false);
  }, []);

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
    const handleInsertCommand = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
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
  const handleExportLogs = useCallback(() => {
    const state = useFlowStore.getState();
    const activeTab = state.terminalActiveTab;
    const selectedNode = state.nodes.find(n => n.id === state.terminalSelectedResourceId);
    const resourceLabel = selectedNode ? ((selectedNode.data?.label as string) || selectedNode.id) : undefined;
    const filename = generateLogFilename(state.currentProject?.name, activeTab, resourceLabel);
    let logsToExport: string[];
    if (activeTab === 'activity') {
      logsToExport = state.activityLogs;
    } else if (state.terminalSelectedResourceId) {
      logsToExport = state.terminalLogs[state.terminalSelectedResourceId] || [];
    } else {
      logsToExport = [];
    }
    exportLogFile(logsToExport, filename);
  }, []);

  const isAdminAuthenticated = useFlowStore((state) => state.isAdminAuthenticated);
  const isAwaitingAdminPassword = useFlowStore((state) => state.isAwaitingAdminPassword);

  const autocompleteNodesSignature = useMemo(
    () => getAutocompleteNodesSignature(nodes),
    [nodes]
  );

  const suggestions = useMemo(() => {
    if (!commandInput.trim()) return EMPTY_SUGGESTIONS;
    return getAutocompleteSuggestions(commandInput, nodes, isAdminAuthenticated, isAwaitingAdminPassword);
  }, [commandInput, autocompleteNodesSignature, isAdminAuthenticated, isAwaitingAdminPassword]);

  useEffect(() => {
    if (suppressAutocompleteRef.current) {
      setIsDropdownOpen(false);
      return;
    }
    if (commandInput.trim().length > 0 && suggestions.length > 0) {
      setIsDropdownOpen(true);
    } else {
      setIsDropdownOpen(false);
      setSelectedIndex(0);
      setSelectedSubIndex(0);
      setHasSuggestionFocus(false);
    }
  }, [commandInput, suggestions]);

  /** Handles raw text input changes and unsuppresses autocomplete menus. */
  const handleInputChange = useCallback((val: string) => {
    suppressAutocompleteRef.current = false;
    setHasSuggestionFocus(false);
    setSelectedIndex(0);
    setSelectedSubIndex(0);
    setCommandInput(val);
  }, [setCommandInput]);

  const activityTabClass = useMemo(() => getTabClass('activity', terminalActiveTab, colorMode), [terminalActiveTab, colorMode]);
  const logsTabClass = useMemo(() => getTabClass('logs', terminalActiveTab, colorMode), [terminalActiveTab, colorMode]);

  /** Sets whether history traversal is active to suppress autocomplete dropdown. */
  const setIsNavigatingHistory = useCallback((navigating: boolean) => {
    suppressAutocompleteRef.current = navigating;
    if (navigating) setHasSuggestionFocus(false);
  }, []);

  /** Returns keyboard focus to the CLI input after a suggestion is applied. */
  const focusCommandInput = useCallback(() => {
    commandInputRef.current?.focus();
  }, []);

  /** Applies a selected autocomplete suggestion to the CLI command input. */
  const handleSelectSuggestion = useCallback((item: SuggestionItem, podName?: string) => {
    suppressAutocompleteRef.current = true;
    if (podName) {
      setCommandInput(`kubectl logs ${podName}`);
    } else if (item.subItems && item.subItems.length > 0) {
      const selectedPod = item.subItems[selectedSubIndex] || item.subItems[0];
      setCommandInput(`kubectl logs ${selectedPod}`);
    } else {
      setCommandInput(item.value);
    }
    setIsDropdownOpen(false);
    setHasSuggestionFocus(false);
    focusCommandInput();
  }, [focusCommandInput, selectedSubIndex, setCommandInput]);

  /** Custom state setter for autocomplete dropdown visibility. */
  const setDropdownOpenCustom = useCallback((open: boolean) => {
    if (!open) {
      suppressAutocompleteRef.current = true;
      setHasSuggestionFocus(false);
    }
    setIsDropdownOpen(open);
  }, []);

  const footerRef = useRef<HTMLDivElement>(null);

  // Click outside listener to dismiss autocomplete dropdown when clicking outside terminal input area
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        setDropdownOpenCustom(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isDropdownOpen, setDropdownOpenCustom]);

  /** Handles keydown keyboard events for navigation, autocomplete cycling, and history traversal. */
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    handleTerminalKeyDown({
      e,
      commandHistory,
      historyIndex,
      setHistoryIndex,
      setCommandInput,
      suggestions,
      selectedIndex,
      setSelectedIndex: focusSuggestion,
      selectedSubIndex,
      setSelectedSubIndex,
      isDropdownOpen,
      setIsDropdownOpen: setDropdownOpenCustom,
      setIsNavigatingHistory,
      isAwaitingAdminPassword,
      onFocusInput: focusCommandInput,
      acceptSuggestionOnEnter: hasSuggestionFocus,
    });
  }, [
    commandHistory,
    historyIndex,
    setHistoryIndex,
    setCommandInput,
    suggestions,
    selectedIndex,
    focusSuggestion,
    selectedSubIndex,
    setSelectedSubIndex,
    isDropdownOpen,
    setDropdownOpenCustom,
    setIsNavigatingHistory,
    isAwaitingAdminPassword,
    focusCommandInput,
    hasSuggestionFocus,
  ]);

  /** Handles terminal form submission on Enter key or button press. */
  const handleCommandSubmit = useCallback((e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setHasSuggestionFocus(false);
    processCommandSubmit(commandInput, setDropdownOpenCustom, setIsNavigatingHistory);
  }, [commandInput, processCommandSubmit, setDropdownOpenCustom, setIsNavigatingHistory]);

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

  return (
    <div
      data-testid="terminal-container"
      onContextMenu={handleTerminalContextMenu}
      className={cn(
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
      <div className="relative flex min-h-0 flex-1">
        <div
          ref={contentAreaRef}
          onScroll={handleScroll}
          className={cn(
            "terminal-content-area custom-scrollbar",
            terminalActiveTab === 'activity' && decorations.length > 0 && "terminal-content-area-with-ruler",
            colorMode === 'dark' ? "bg-slate-950/40" : "bg-slate-50/30"
          )}
        >
          <TerminalLogBody
            isSimulating={isSimulating}
            terminalActiveTab={terminalActiveTab}
            activeLogs={activeLogs}
            loggableResources={loggableResources}
            paginatedLogs={paginatedLogs}
            searchQuery={searchQuery}
            colorMode={colorMode}
            startSimulation={startSimulation}
            currentPage={currentPage}
            pageSize={PAGE_SIZE}
            commandDecorations={terminalActiveTab === 'activity' ? decorations : EMPTY_COMMAND_DECORATIONS}
            registerLineRef={registerLine}
          />
          <div ref={terminalEndRef} />
        </div>
        {terminalActiveTab === 'activity' && decorations.length > 0 && (
          <CommandOverviewRuler
            decorations={decorations}
            onSelect={scrollToCommand}
            colorMode={colorMode}
          />
        )}
      </div>

      {/* Fixed bottom footer for pagination and input form */}
      {((terminalActiveTab === 'logs' && filteredLogs.length > 0) || terminalActiveTab === 'activity') && (
        <div
          ref={footerRef}
          className={cn(
            "terminal-footer",
            colorMode === 'dark'
              ? "border-slate-800 bg-slate-950/95 text-slate-400"
              : "border-slate-200 bg-white/95 text-slate-500"
          )}
        >
          {terminalActiveTab === 'logs' && filteredLogs.length > 0 && (
            <TerminalPaginationBar
              filteredLogsLength={filteredLogs.length}
              currentPage={currentPage}
              pageSize={PAGE_SIZE}
              totalPages={totalPages}
              colorMode={colorMode}
              setCurrentPage={setCurrentPage}
              isAutoscroll={isAutoscroll}
              onToggleAutoscroll={handleToggleAutoscroll}
            />
          )}

          {terminalActiveTab === 'activity' && (
            <TerminalCommandForm
              onSubmit={handleCommandSubmit}
              commandInput={commandInput}
              onInputChange={handleInputChange}
              onKeyDown={handleKeyDown}
              colorMode={colorMode}
              isAutoscroll={isAutoscroll}
              onToggleAutoscroll={handleToggleAutoscroll}
              suggestions={suggestions}
              isDropdownOpen={isDropdownOpen}
              selectedIndex={selectedIndex}
              selectedSubIndex={selectedSubIndex}
              hasActiveSelection={hasSuggestionFocus}
              onSelectSuggestion={handleSelectSuggestion}
              onHoverIndex={hoverSuggestion}
              inputRef={commandInputRef}
            />
          )}
        </div>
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

export const TerminalPanel = (props: TerminalPanelProps) => {
  const isTerminalOpen = useFlowStore((state) => state.isTerminalOpen);
  if (!props.isDetached && !isTerminalOpen) return null;
  return <TerminalPanelContent {...props} />;
};