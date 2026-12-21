import { findNodeByTargetName } from './log/nodeLookup';
import { printNodeEnvironment, printContainerEnv } from './log/envPrinters';
import { CommandContext } from './commandContext';

/**
 * Handles 'kubectl describe deployment [<name>]' commands.
 *
 * Without a name, prints a compact summary per Deployment on the canvas. With a
 * name, prints full details for the matching deployment including labels,
 * selector, replica counts, rolling-update strategy, container image/limits,
 * environment variables (`printNodeEnvironment`) and a sample event line. Logs a
 * NotFound error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, isSimulating, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDescribeDeploymentCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+describe\s+(deploy(?:ment)?)(?:\s+([a-z0-9-]+))?/i.exec(cmd.trim());
  if (!match) return false;

  const targetName = match[2] ? match[2].toLowerCase() : '';
  const deploys = ctx.nodes.filter(n => n.type === 'Deployment');

  if (!targetName) {
    if (deploys.length === 0) {
      ctx.addActivityLog('No deployments found on the canvas.');
      return true;
    }
    deploys.forEach(foundNode => {
      const name = foundNode.data?.label || foundNode.id;
      const replicas = foundNode.data?.replicas || 1;
      const image = foundNode.data?.image || 'nginx:latest';
      ctx.addActivityLog(`Name:                   ${name}`);
      ctx.addActivityLog(`Namespace:              default`);
      ctx.addActivityLog(`Replicas:               ${replicas} desired | ${replicas} updated | ${replicas} total`);
      ctx.addActivityLog(`Image:                  ${image}`);
      ctx.addActivityLog(`---`);
    });
    return true;
  }

  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    const name = foundNode.data.label || foundNode.id;
    const replicas = foundNode.data.replicas || 1;
    const image = foundNode.data.image || 'nginx:latest';
    const cpu = foundNode.data.cpuLimit || '500m';
    const memory = foundNode.data.memoryLimit || '256Mi';

    ctx.addActivityLog(`Name:                   ${name}`);
    ctx.addActivityLog(`Namespace:              default`);
    ctx.addActivityLog(`CreationTimestamp:      Mon, 01 Jan 2026 00:00:00 +0000`);
    ctx.addActivityLog(`Labels:                 app=${name}`);
    ctx.addActivityLog(`Selector:               app=${name}`);
    ctx.addActivityLog(`Replicas:               ${replicas} desired | ${replicas} updated | ${replicas} total | ${ctx.isSimulating ? replicas : 0} available`);
    ctx.addActivityLog(`StrategyType:           RollingUpdate`);
    ctx.addActivityLog(`RollingUpdateStrategy:  25% max unavailable, 25% max surge`);
    ctx.addActivityLog(`Pod Template:`);
    ctx.addActivityLog(`  Labels:  app=${name}`);
    ctx.addActivityLog(`  Containers:`);
    ctx.addActivityLog(`   app-container:`);
    ctx.addActivityLog(`    Image:        ${image}`);
    ctx.addActivityLog(`    Limits:`);
    ctx.addActivityLog(`      cpu:        ${cpu}`);
    ctx.addActivityLog(`      memory:     ${memory}`);
    printNodeEnvironment(foundNode.data, ctx.addActivityLog);
    ctx.addActivityLog(`Events:`);
    ctx.addActivityLog(`  Type    Reason             Age   From                   Message`);
    ctx.addActivityLog(`  ----    ------             ----  ----                   -------`);
    ctx.addActivityLog(`  Normal  ScalingReplicaSet  2m    deployment-controller  Scaled up replica set ${name}-7b64 to ${replicas}`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl exec <pod> -- env' and interactive container shell execution commands.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context.
 * @returns True if command was matched and handled; false otherwise.
 */
export const handleExecCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const trimmed = cmd.trim();
  const match = /^kubectl\s+exec(?:\s+-[a-z]+)?\s+([a-z0-9-]+)/i.exec(trimmed);
  if (!match) return false;

  const targetPod = match[1].toLowerCase();
  const rest = trimmed.slice(match[0].length).trim();
  const unescaped = rest.startsWith('--') ? rest.slice(2).trim() : rest;
  const subCmd = (unescaped || 'env').toLowerCase();

  const foundNode = findNodeByTargetName(ctx.nodes, targetPod, ['Pod', 'Deployment']);
  if (!foundNode) {
    ctx.addActivityLog(`Error from server (NotFound): pods "${targetPod}" not found`);
    return true;
  }

  if (subCmd === 'sh' || subCmd === 'bash') {
    ctx.addActivityLog(`Connected to container "app-container" in pod "${targetPod}".`);
    ctx.addActivityLog(`(Simulated shell session. Type "env" to view environment variables or "exit" to disconnect)`);
    return true;
  }

  printContainerEnv(foundNode, ctx.addActivityLog);
  return true;
};
