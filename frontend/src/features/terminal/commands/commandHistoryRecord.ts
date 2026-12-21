import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import type { CommandContext } from '../commandContext';
import { detectCommandStatus, type TerminalCommandStatus } from '../log/logStyling';
import { formatCommandTimestamp } from '../log/logFormatting';
import { executeKubectlCommand } from './dispatchCommand';

/** State captured before a command runs, used to scope its outcome and JSONL entry. */
export interface SharedCommandRecord {
  /** Literal `$ command` line emitted to the activity log. */
  echoLine: string;
  /** Activity log length before the echo was added. */
  outputStart: number;
  /** Timestamp shared by the history entry and the JSONL result entry. */
  timestamp: string;
  /** False while a password is pending, when no history entry may be stored. */
  recorded: boolean;
}

/**
 * Opens a shared command-history record before the command is executed.
 * Skips recording entirely while an admin password is expected.
 */
export const beginSharedCommandRecord = (command: string): SharedCommandRecord => {
  const store = useFlowStore.getState();
  const timestamp = formatCommandTimestamp();
  const echoLine = `$ ${command}`;
  const outputStart = store.activityLogs.length;
  const recorded = !store.isAwaitingAdminPassword;

  if (recorded) {
    store.addTerminalCommandHistoryEntry({
      id: String(store.terminalCommandHistory.length + 1),
      command,
      timestamp,
    });
  }

  return { echoLine, outputStart, timestamp, recorded };
};

/**
 * Closes a record with the outcome derived from its own output lines.
 * The result is mirrored to JSONL with the existing four-field schema:
 * `level` carries success/info or failure/error, `message` carries the marker.
 */
export const finishSharedCommandRecord = (record: SharedCommandRecord): TerminalCommandStatus => {
  const lines = useFlowStore.getState().activityLogs.slice(record.outputStart);
  const echoIndex = lines.indexOf(record.echoLine);
  const outputLines = echoIndex >= 0 ? lines.slice(echoIndex + 1) : lines;
  const status = detectCommandStatus(outputLines);

  if (record.recorded) {
    useFlowStore.getState().setLatestTerminalCommandStatus(status);
  }
  const level = record.recorded && status === 'failure' ? 'error' : 'info';
  const marker = record.recorded ? `[${status.toUpperCase()}] ` : '';
  getBackendGateway()
    .writeLogFields('kubeconsole', level, `${record.timestamp} ${marker}${record.echoLine}`, {
      id: crypto.randomUUID(),
      actor: useFlowStore.getState().activeIdentity,
      status: record.recorded ? status : undefined,
    })
    .catch(() => {});
  return status;
};

/**
 * Executes a terminal command using the live store as its only context.
 * Used when a command arrives from a detached terminal window. History is
 * written to the shared store so `history` and decorations stay accurate.
 *
 * @param cmd - Raw command received from the detached terminal.
 */
export const executeTerminalCommandFromStore = (cmd: string): void => {
  const command = cmd.trim();
  if (!command) return;

  const state = useFlowStore.getState();
  const isAwaitingPassword = Boolean(state.isAwaitingAdminPassword);
  const displayCommand = isAwaitingPassword ? '*'.repeat(command.length) : command;
  const record = beginSharedCommandRecord(displayCommand);

  state.addActivityLog(record.echoLine);

  if (command.toLowerCase() === 'clear') {
    finishSharedCommandRecord(record);
    state.clearTerminalLogs();
    return;
  }

  const ctx: CommandContext = {
    cmd: command,
    cmdLower: command.toLowerCase(),
    nodes: state.nodes,
    isSimulating: state.isSimulating,
    addActivityLog: state.addActivityLog,
    deleteNodes: state.deleteNodes,
    getStoreState: () => useFlowStore.getState(),
    setStoreState: (partial) => useFlowStore.setState(partial),
    updateNodeData: state.updateNodeData,
  };

  executeKubectlCommand(
    command,
    ctx,
    (id) => useFlowStore.getState().setTerminalSelectedResourceId(id),
    (tab) => useFlowStore.getState().setTerminalActiveTab(tab),
    useFlowStore.getState().terminalCommandHistory
  );
  finishSharedCommandRecord(record);
};
