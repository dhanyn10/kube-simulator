import { useState, useCallback, useMemo } from 'react';
import { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import {
  CommandContext,
  handleAdminCommands,
  handleApplyCommand,
  handleGetAllCommand,
  handleScaleCommand,
  handleSetImageCommand,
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
} from './terminalCommands';
import { evaluateRbacForCommand } from './terminalConfigCommands';
import { createDefaultTerminalCommandFactory } from './commandFactory';
import {
  CommandHistoryEntry,
  detectCommandStatus,
  formatCommandTimestamp,
  toHistoryCommands,
} from './terminalLogUtils';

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

/** Appends a command to the shared history; returns false when a password is pending. */
const appendSharedHistoryEntry = (command: string, timestamp: string): boolean => {
  const store = useFlowStore.getState();
  if (store.isAwaitingAdminPassword) return false;
  store.addTerminalCommandHistoryEntry({
    id: String(store.terminalCommandHistory.length + 1),
    command,
    timestamp,
  });
  return true;
};

/** Records the outcome of the output produced by a just-executed command. */
const finalizeSharedHistoryStatus = (echoLine: string, outputStart: number): void => {
  const lines = useFlowStore.getState().activityLogs.slice(outputStart);
  const echoIndex = lines.indexOf(echoLine);
  const outputLines = echoIndex >= 0 ? lines.slice(echoIndex + 1) : lines;
  useFlowStore.getState().setLatestTerminalCommandStatus(detectCommandStatus(outputLines));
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
  const timestamp = formatCommandTimestamp();
  const echoLine = `$ ${displayCommand}`;
  const outputStart = state.activityLogs.length;

  state.addActivityLog(echoLine);
  getBackendGateway().writeLog('kubeconsole', 'info', `${timestamp} ${echoLine}`).catch(() => {});

  const recorded = appendSharedHistoryEntry(displayCommand, timestamp);
  if (command.toLowerCase() === 'clear') {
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
  if (recorded) finalizeSharedHistoryStatus(echoLine, outputStart);
};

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
    const timestamp = formatCommandTimestamp();
    const echoLine = `$ ${displayCmd}`;
    const outputStart = useFlowStore.getState().activityLogs.length;

    // The detached window only forwards; the main window owns the shared history.
    const recorded = !isAwaitingPassword && !executeCommand
      ? appendSharedHistoryEntry(displayCmd, timestamp)
      : false;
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

    getBackendGateway().writeLog('kubeconsole', 'info', `${timestamp} ${echoLine}`).catch(() => {});

    if (cmd.toLowerCase() === 'clear') {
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
    if (recorded) finalizeSharedHistoryStatus(echoLine, outputStart);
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
