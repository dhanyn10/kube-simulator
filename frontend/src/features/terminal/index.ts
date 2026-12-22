/**
 * Terminal feature — public API.
 *
 * This barrel is the single entry point for the feature: consumers import from
 * `@/features/terminal` instead of reaching into individual modules.
 */


export type { SuggestionItem } from './autocomplete/types';
export { handleGetPods, handleGetDeployments, handleGetServices } from './handlers/getHandlers';
export { handleLogsCommand, handleHistoryCommand, handleHelpCommand } from './handlers/commandInfo';
export { handleDescribeCommand } from './handlers/describeCommands';
export { formatCommandTimestamp, generateLogFilename, exportLogFile } from './log/logFormatting';
export { useTerminalSync } from './useTerminalSync';
export { emitLiveConfigMapCommand, emitLiveSecretCommand, emitLiveHpaCommand, emitLiveRoleCommand } from './liveUpdateCommands';
export { TerminalPanel } from './TerminalPanel';
export { DetachedTerminal } from './DetachedTerminal';
