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
