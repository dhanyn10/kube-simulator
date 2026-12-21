import { useState, useCallback, useMemo } from 'react';
import type { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import type { CommandContext } from './commandContext';
import { executeKubectlCommand } from './commands/dispatchCommand';
import {
  beginSharedCommandRecord,
  finishSharedCommandRecord,
} from './commands/commandHistoryRecord';
import { toHistoryCommands } from './log/logFormatting';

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
