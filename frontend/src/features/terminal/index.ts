/**
 * Terminal feature — public API.
 *
 * This barrel is the single entry point for the feature: consumers import from
 * `@/features/terminal` instead of reaching into individual modules.
 */
export type { SuggestionItem, CommandSpecNode } from './autocomplete/types';
export {
  ADMIN_SUGGESTIONS,
  KUBECTL_TOP_COMMANDS,
  CONFIG_SUBCOMMANDS,
  GET_SUBCOMMANDS,
  UTILITY_COMMANDS,
  COMMAND_SPEC_TREE,
  ADMIN_SPEC_TREE,
} from './autocomplete/catalog';
export {
  getDeploymentNames,
  getPodNames,
  getRoleBindingNames,
  getRoleNames,
  getConfigMapNames,
  getSecretNames,
} from './autocomplete/canvasNames';
export { getKubectlSubcommandCandidates } from './autocomplete/candidates';
export { trimSuggestionLabel } from './autocomplete/ranking';
export {
  getAutocompleteNodesSignature,
  getAutocompleteSuggestions,
  resolveInlineCompletion,
} from './autocomplete/suggestions';

export type { CommandContext } from './commandContext';
export { handleApplyCommand } from './commands/applyCommand';
export { handleAdminCommands } from './commands/adminCommands';
export {
  handleGetSecretsCommand,
  handleDescribeSecretCommand,
  handleGetConfigMapsCommand,
  handleDescribeConfigMapCommand,
} from './commands/secretConfigMapCommands';
export { handleGetAllCommand } from './commands/getAllCommand';
export { handleGetRolesCommand, handleDescribeRoleCommand } from './commands/roleCommands';
export {
  handleScaleCommand,
  handleSetImageCommand,
  handleSetResourcesCommand,
} from './commands/scaleSetCommands';
export {
  handleRolloutStatusCommand,
  handleRolloutHistoryCommand,
  handleRolloutUndoCommand,
} from './commands/rolloutCommands';
export {
  handleDeleteDeploymentCommand,
  handleDeleteServiceCommand,
  handleDeletePodCommand,
} from './commands/deleteCommands';
export * from './execCommands';
export * from './rbac/permissions';
export * from './rbac/commandRbac';
export * from './commands/configCommands';

export {
  handleGetPods,
  handleGetDeployments,
  handleGetNamespaces,
  handleGetStatefulSets,
  handleGetPvcs,
  handleGetServices,
  handleGetCommands,
} from './handlers/getHandlers';
export {
  handleLogsCommand,
  handleHistoryCommand,
  handleHelpCommand,
} from './handlers/commandInfo';
export { handleDescribeCommand } from './handlers/describeCommands';
export * from './terminalKeyDown';

export type { CommandHistoryEntry } from '@/types';
export {
  findNodeByTargetName,
  extractAttachedResources,
  getPodDisplayStatus,
} from './log/nodeLookup';
export {
  formatCommandTimestamp,
  toHistoryCommands,
  makeDivider,
  generateLogFilename,
  exportLogFile,
} from './log/logFormatting';
export {
  detectCommandStatus,
  deriveCommandMarkers,
  getLogLineColorClass,
  compileLogHighlightPattern,
  formatLogLineContent,
} from './log/logStyling';
export type { TerminalCommandStatus, TerminalCommandMarker } from './log/logStyling';
export { printNodeEnvironment, printContainerEnv } from './log/envPrinters';

export * from './useCommandDecorations';
export * from './commands/dispatchCommand';
export * from './commands/commandHistoryRecord';
export * from './useTerminalCommandSubmit';
export * from './useTerminalLogs';
export * from './useTerminalScroll';
export * from './terminalSyncProtocol';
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
