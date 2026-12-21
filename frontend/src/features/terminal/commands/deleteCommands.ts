import { syncDeployment } from '@/store/nodeHelpers';
import { findNodeByTargetName } from '../log/nodeLookup';
import { CommandContext, getNodeData } from '../commandContext';

/**
 * Handles 'kubectl delete deployment|statefulset|sts <name>' commands.
 *
 * Removes the matching Deployment or StatefulSet node from the canvas and logs
 * the deletion. Logs a NotFound error when no such workload exists.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, deleteNodes, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDeleteDeploymentCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+delete\s+(deploy(?:ment)?|statefulset|sts)\s+([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, ['Deployment', 'StatefulSet']);

  if (foundNode) {
    const label = getNodeData(foundNode).label || foundNode.id;
    ctx.deleteNodes([foundNode]);
    ctx.addActivityLog(`${foundNode.type.toLowerCase()} "${label}" deleted`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): deployment "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl delete service <name>' commands.
 *
 * Removes the matching Service node from the canvas and logs the deletion.
 * Logs a NotFound error when no such service exists.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, deleteNodes, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDeleteServiceCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+delete\s+service\s+([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[1].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, ['Service']);

  if (foundNode) {
    const label = getNodeData(foundNode).label || foundNode.id;
    ctx.deleteNodes([foundNode]);
    ctx.addActivityLog(`service "${label}" deleted`);
  } else {
    ctx.addActivityLog(`Error from server (NotFound): service "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles 'kubectl delete pod <name>' commands.
 *
 * Deletes the Pod from the canvas. When the pod is attached to a Deployment or ReplicaSet,
 * triggers the simulated ReplicaSet self-healing flow (replacement pod is recreated via
 * `syncDeployment`) instead of a plain delete. Logs a NotFound error when the pod isn't found.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, deleteNodes, setState, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDeletePodCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+delete\s+(pod|pods)\s+([a-z0-9-]+)/i.exec(cmd);
  if (!match) return false;

  const targetName = match[2].toLowerCase();
  const foundNode = findNodeByTargetName(ctx.nodes, targetName, 'Pod');

  if (foundNode) {
    ctx.addActivityLog(`pod "${foundNode.data.label || foundNode.id}" deleted`);

    if (foundNode.parentId) {
      const parent = ctx.nodes.find(n => n.id === foundNode.parentId);
      if (parent?.type === 'Deployment' || parent?.type === 'ReplicaSet') {
        ctx.addActivityLog(`[self-healing] ReplicaSet controller detected 1 terminated pod!`);
        ctx.addActivityLog(`[self-healing] Creating a new replacement pod automatically to satisfy desired replicas...`);

        const filteredNodes = ctx.nodes.filter(n => n.id !== foundNode.id);
        const store = ctx.getStoreState();
        const { updatedDeployment, laidOut } = syncDeployment(parent, filteredNodes, 0, () => store);

        const syncedLaidOut = laidOut.map(p => {
          const isNew = !filteredNodes.some(fn => fn.id === p.id);
          if (isNew) {
            return {
              ...p,
              data: {
                ...p.data,
                status: 'pending',
                pendingTicks: 0,
              }
            };
          }
          return p;
        });

        const finalNodes = [
          ...filteredNodes.filter(n => n.id !== parent.id && n.parentId !== parent.id),
          updatedDeployment,
          ...syncedLaidOut
        ];

        ctx.setStoreState({ nodes: finalNodes });
      } else {
        ctx.deleteNodes([foundNode]);
      }
    } else {
      ctx.deleteNodes([foundNode]);
    }
  } else {
    ctx.addActivityLog(`Error from server (NotFound): pod "${targetName}" not found`);
  }
  return true;
};
