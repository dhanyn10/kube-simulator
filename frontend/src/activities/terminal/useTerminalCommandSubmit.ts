import { useState, useCallback } from 'react';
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
import { CommandHistoryEntry, formatCommandTimestamp } from './terminalLogUtils';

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

/**
 * Executes a terminal command using the live store as its only context.
 * Used when a command arrives from a detached terminal window.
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

  state.addActivityLog(`$ ${displayCommand}`);
  getBackendGateway().writeLog('kubeconsole', 'info', `${timestamp} $ ${displayCommand}`).catch(() => {});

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
    (tab) => useFlowStore.getState().setTerminalActiveTab(tab)
  );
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
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [commandHistoryEntries, setCommandHistoryEntries] = useState<CommandHistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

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
    const newEntry: CommandHistoryEntry = {
      id: String(commandHistoryEntries.length + 1),
      command: displayCmd,
      timestamp,
    };

    const nextHistoryEntries = isAwaitingPassword
      ? commandHistoryEntries
      : [...commandHistoryEntries, newEntry];

    if (!isAwaitingPassword) {
      setCommandHistoryEntries(nextHistoryEntries);
      setCommandHistory(prev => (prev.at(-1) === cmd ? prev : [...prev, cmd]));
    }
    setHistoryIndex(-1);

    if (executeCommand) {
      if (shouldAwaitPasswordLocally(cmd)) {
        useFlowStore.setState({ isAwaitingAdminPassword: true });
      }
      executeCommand(cmd);
      return;
    }

    const addActivityLog = useFlowStore.getState().addActivityLog;
    addActivityLog(`$ ${displayCmd}`);

    getBackendGateway().writeLog('kubeconsole', 'info', `${timestamp} $ ${displayCmd}`).catch(() => {});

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

    executeKubectlCommand(cmd, ctx, setTerminalSelectedResourceId, setTerminalActiveTab, nextHistoryEntries);
  }, [
    nodes,
    isSimulating,
    clearTerminalLogs,
    setTerminalSelectedResourceId,
    setTerminalActiveTab,
    commandHistoryEntries,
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
