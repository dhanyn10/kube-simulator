import { useState, useCallback, useMemo } from 'react';
import { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import type { CommandHistoryEntry } from '@/types';
import { CommandContext } from './commandContext';
import { handleAdminCommands } from './commands/adminCommands';
import { handleApplyCommand } from './commands/applyCommand';
import { handleGetAllCommand } from './commands/getAllCommand';
import {
  handleScaleCommand,
  handleSetImageCommand,
  handleSetResourcesCommand,
} from './commands/scaleSetCommands';
import {
  handleRolloutStatusCommand,
  handleRolloutHistoryCommand,
  handleRolloutUndoCommand,
} from './commands/rolloutCommands';
import {
  handleDeletePodCommand,
  handleDeleteDeploymentCommand,
  handleDeleteServiceCommand,
} from './commands/deleteCommands';
import {
  handleGetRolesCommand,
  handleDescribeRoleCommand,
} from './commands/roleCommands';
import {
  handleGetConfigMapsCommand,
  handleDescribeConfigMapCommand,
  handleGetSecretsCommand,
  handleDescribeSecretCommand,
} from './commands/secretConfigMapCommands';
import { handleDescribeDeploymentCommand, handleExecCommand } from './execCommands';
import { evaluateRbacForCommand } from './terminalConfigCommands';
import { formatLiveSyncAck } from './liveSyncAck';
import { createDefaultTerminalCommandFactory } from './commandFactory';
import { detectCommandStatus, type TerminalCommandStatus } from './log/logStyling';
import { formatCommandTimestamp, toHistoryCommands } from './log/logFormatting';

/**
 * Executes a terminal command string through the full dispatch pipeline:
 * 1. Admin commands via `handleAdminCommands`.
 * 2. RBAC permission check via `evaluateRbacForCommand`.
 * 3. Operational handlers (apply, get all, scale, set image, rollout, delete, describe...).
 * 4. `TerminalCommandFactory` chain (config, get, logs, history, help).
 * 5. Fallback: logs "kubectl-mock: command not found".
 *
 * @param cmd - The raw user-typed command string.
 * @param ctx - Command execution context (nodes, store getters, callbacks).
 * @param setTerminalSelectedResourceId - Callback to select the target node in the canvas.
 * @param setTerminalActiveTab - Callback to switch the terminal output stream tab ('activity' | 'logs').
 * @param historyEntries - Recorded command history (passed to `history` command).
 */
export const executeKubectlCommand = (
  cmd: string,
  ctx: CommandContext,
  setTerminalSelectedResourceId: (id: string | null) => void,
  setTerminalActiveTab: (tab: 'activity' | 'logs') => void,
  historyEntries: CommandHistoryEntry[] = []
) => {
  const fullCtx: CommandContext = {
    ...ctx,
    cmd,
    cmdLower: cmd.toLowerCase(),
  };

  if (handleAdminCommands(cmd, fullCtx)) {
    return;
  }

  const factory = createDefaultTerminalCommandFactory({
    nodes: fullCtx.nodes,
    isSimulating: fullCtx.isSimulating,
    historyEntries,
    setTerminalSelectedResourceId,
    setTerminalActiveTab,
  });

  // Evaluate RBAC permissions for operational commands
  if (!evaluateRbacForCommand(cmd, fullCtx)) {
    return;
  }

  const commandHandlers = [
    handleApplyCommand,
    handleGetAllCommand,
    handleScaleCommand,
    handleSetImageCommand,
    handleSetResourcesCommand,
    handleRolloutStatusCommand,
    handleRolloutHistoryCommand,
    handleRolloutUndoCommand,
    handleDeletePodCommand,
    handleDeleteDeploymentCommand,
    handleDeleteServiceCommand,
    handleDescribeDeploymentCommand,
    handleGetRolesCommand,
    handleDescribeRoleCommand,
    handleGetConfigMapsCommand,
    handleDescribeConfigMapCommand,
    handleGetSecretsCommand,
    handleDescribeSecretCommand,
    handleExecCommand,
  ];

  for (const handler of commandHandlers) {
    if (handler(cmd, fullCtx)) return;
  }

  if (factory.execute(fullCtx)) {
    return;
  }

  // Canvas-originated commands (Play-mode UI sync) describe a change the store
  // already applied; acknowledge them instead of reporting "command not found".
  if (fullCtx.liveSync) {
    fullCtx.addActivityLog(formatLiveSyncAck(cmd));
    return;
  }

  fullCtx.addActivityLog(`kubectl-mock: command not found: "${cmd}". Type "help" to see available commands.`);
};

/**
 * Checks whether a detached window should mask its input immediately after
 * `kubesim admin`, before the main window's state broadcast arrives.
 *
 * @param cmd - Command submitted from the detached terminal.
 */
const shouldAwaitPasswordLocally = (cmd: string): boolean => {
  const state = useFlowStore.getState();
  return (
    cmd.trim().toLowerCase() === 'kubesim admin' &&
    !state.isAdminAuthenticated &&
    !state.isAwaitingAdminPassword
  );
};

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

/**
 * React hook that owns terminal command input, history navigation and submission.
 *
 * Holds the current input value and history cursor, exposes the shared terminal
 * command history from the store, and returns a `processCommandSubmit` callback
 * that echoes the command, records it in shared history/JSONL, and dispatches it
 * through `executeKubectlCommand`. When `executeCommand` is provided (detached
 * window mode) the callback only forwards the command to the main window instead
 * of executing and logging it locally. Admin password input is masked with `*`.
 *
 * @param nodes - Active canvas nodes passed to the command context.
 * @param isSimulating - Whether the simulation is currently running.
 * @param clearTerminalLogs - Callback used by the `clear` command.
 * @param setTerminalSelectedResourceId - Selects a node in the canvas from a command.
 * @param setTerminalActiveTab - Switches the terminal stream tab from a command.
 * @param executeCommand - Optional forwarder used by detached windows.
 * @returns An object with `commandInput`, `setCommandInput`, `commandHistory`,
 *   `commandHistoryEntries`, `historyIndex`, `setHistoryIndex` and
 *   `processCommandSubmit`.
 */
export const useTerminalCommandSubmit = (
  nodes: Node[],
  isSimulating: boolean,
  clearTerminalLogs: () => void,
  setTerminalSelectedResourceId: (id: string | null) => void,
  setTerminalActiveTab: (tab: 'activity' | 'logs') => void,
  executeCommand?: (command: string) => void
) => {
  const [commandInput, setCommandInput] = useState('');
  const [historyIndex, setHistoryIndex] = useState(-1);
  const commandHistoryEntries = useFlowStore((state) => state.terminalCommandHistory);
  const commandHistory = useMemo(() => toHistoryCommands(commandHistoryEntries), [commandHistoryEntries]);

  const processCommandSubmit = useCallback((
    cmdInput: string,
    setIsDropdownOpen: (open: boolean) => void,
    setIsNavigatingHistory: (navigating: boolean) => void
  ) => {
    const cmd = cmdInput.trim();
    setIsDropdownOpen(false);
    setIsNavigatingHistory(false);
    if (!cmd) return;

    setCommandInput('');

    const isAwaitingPassword = Boolean(useFlowStore.getState().isAwaitingAdminPassword);
    const displayCmd = isAwaitingPassword ? '*'.repeat(cmd.length) : cmd;
    const echoLine = `$ ${displayCmd}`;

    // The detached window only forwards; the main window owns logging and history.
    const record = executeCommand ? undefined : beginSharedCommandRecord(displayCmd);
    setHistoryIndex(-1);

    if (executeCommand) {
      if (shouldAwaitPasswordLocally(cmd)) {
        useFlowStore.setState({ isAwaitingAdminPassword: true });
      }
      executeCommand(cmd);
      return;
    }

    const addActivityLog = useFlowStore.getState().addActivityLog;
    addActivityLog(echoLine);

    if (cmd.toLowerCase() === 'clear') {
      if (record) finishSharedCommandRecord(record);
      clearTerminalLogs();
      return;
    }

    const ctx: CommandContext = {
      cmd,
      cmdLower: cmd.toLowerCase(),
      nodes,
      isSimulating,
      addActivityLog,
      deleteNodes: (nodesToDelete) => useFlowStore.getState().deleteNodes(nodesToDelete),
      getStoreState: () => useFlowStore.getState(),
      setStoreState: (partial) => useFlowStore.setState(partial),
      updateNodeData: (id, data) => useFlowStore.getState().updateNodeData(id, data),
    };

    executeKubectlCommand(
      cmd,
      ctx,
      setTerminalSelectedResourceId,
      setTerminalActiveTab,
      useFlowStore.getState().terminalCommandHistory
    );
    if (record) finishSharedCommandRecord(record);
  }, [
    nodes,
    isSimulating,
    clearTerminalLogs,
    setTerminalSelectedResourceId,
    setTerminalActiveTab,
    executeCommand,
  ]);

  return {
    commandInput,
    setCommandInput,
    commandHistory,
    commandHistoryEntries,
    historyIndex,
    setHistoryIndex,
    processCommandSubmit,
  };
};
