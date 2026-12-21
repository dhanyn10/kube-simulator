import { findNodeByTargetName } from '../log/nodeLookup';
import { CommandContext } from '../commandContext';

/**
 * Handles 'kubectl rollout status deployment/<name>' commands.
 *
 * Reports the in-progress rollout status for a deployment that is currently
 * rolling out, or that the rollout completed successfully. Logs a NotFound
 * error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleRolloutStatusCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+rollout\s+status\s+(deploy(?:ment)?)\/([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    if (foundNode.data.isRollingUpdate) {
      ctx.addActivityLog(`Waiting for deployment "${foundNode.data.label || foundNode.id}" rollout to finish: ${foundNode.data.rolloutStatus || 'Updating replicas...'}`);
    } else {
      ctx.addActivityLog(`deployment "${foundNode.data.label || foundNode.id}" successfully rolled out`);
    }
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl rollout history deployment/<name>' commands.
 *
 * Prints a REVISION / CHANGE-CAUSE table derived from the node's
 * `rolloutRevisions`, falling back to the current image as revision 1. Logs a
 * NotFound error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleRolloutHistoryCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+rollout\s+history\s+(deploy(?:ment)?)\/([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    const revisions = foundNode.data.rolloutRevisions || [foundNode.data.image || 'nginx:latest'];
    ctx.addActivityLog(`REVISION  CHANGE-CAUSE`);
    revisions.forEach((rev: string, index: number) => {
      ctx.addActivityLog(`${index + 1}         kubectl set image deployment/${foundNode.data.label || foundNode.id} to ${rev}`);
    });
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl rollout undo deployment/<name>' commands.
 *
 * Rolls the deployment back to its previous revision by re-applying the
 * second-to-last entry of `rolloutRevisions` as a new rolling update. When fewer
 * than two revisions exist, logs that there is nothing to roll back to. Logs a
 * NotFound error when the deployment isn't on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, updateNodeData, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleRolloutUndoCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+rollout\s+undo\s+(deploy(?:ment)?)\/([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Deployment');

  if (foundNode) {
    const revisions = foundNode.data.rolloutRevisions || [];
    if (revisions.length < 2) {
      ctx.addActivityLog(`[rollout] No previous revision found to rollback.`);
      return true;
    }
    const previousImage = revisions[revisions.length - 2];
    const newRevisions = [...revisions, previousImage];

    ctx.updateNodeData(foundNode.id, {
      rolloutTargetImage: previousImage,
      originalImage: foundNode.data.image,
      isRollingUpdate: true,
      rolloutStatus: `Updating 0/${foundNode.data.replicas || 1} replicas...`,
      rolloutRevisions: newRevisions,
    });

    ctx.addActivityLog(`deployment.apps/${foundNode.data.label || foundNode.id} rolled back to revision ${revisions.length - 1} (${previousImage})`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};
