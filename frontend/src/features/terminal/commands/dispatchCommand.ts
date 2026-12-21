import type { CommandHistoryEntry } from '@/types';
import type { CommandContext } from '../commandContext';
import { handleAdminCommands } from './adminCommands';
import { handleApplyCommand } from './applyCommand';
import { handleGetAllCommand } from './getAllCommand';
import {
  handleScaleCommand,
  handleSetImageCommand,
  handleSetResourcesCommand,
} from './scaleSetCommands';
import {
  handleRolloutStatusCommand,
  handleRolloutHistoryCommand,
  handleRolloutUndoCommand,
} from './rolloutCommands';
import {
  handleDeletePodCommand,
  handleDeleteDeploymentCommand,
  handleDeleteServiceCommand,
} from './deleteCommands';
import {
  handleGetRolesCommand,
  handleDescribeRoleCommand,
} from './roleCommands';
import {
  handleGetConfigMapsCommand,
  handleDescribeConfigMapCommand,
  handleGetSecretsCommand,
  handleDescribeSecretCommand,
} from './secretConfigMapCommands';
import { handleDescribeDeploymentCommand, handleExecCommand } from '../execCommands';
import { evaluateRbacForCommand } from '../rbac/commandRbac';
import { formatLiveSyncAck } from '../liveSyncAck';
import { createDefaultTerminalCommandFactory } from '../commandFactory';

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
