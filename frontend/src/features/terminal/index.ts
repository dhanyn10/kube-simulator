/**
 * Terminal feature — public API.
 *
 * This barrel is the single entry point for the feature: consumers import from
 * `@/features/terminal` instead of reaching into individual modules.
 */
export * from './terminalAutocomplete';
export * from './terminalCommands';
export * from './execCommands';
export * from './terminalConfigCommands';
export * from './terminalHandlers';
export * from './terminalKeyDown';
export * from './terminalLogUtils';
export * from './useCommandDecorations';
export * from './useTerminalCommandSubmit';
export * from './useTerminalLogs';
export * from './useTerminalScroll';
export * from './useTerminalSync';
export * from './liveUpdateCommands';
export * from './commandFactory';
export * from './liveSyncAck';
export * from './CommandOverviewRuler';
export * from './TerminalPanel';
export * from './DetachedTerminal';
export * from './TerminalToolbar';
export * from './TerminalLogBody';
export * from './TerminalCommandForm';
export * from './TerminalPaginationBar';
export * from './TerminalMinimizedTrigger';
export * from './AutocompleteItem';
export * from './TerminalContextMenu';
