import { CommandContext } from '../commandContext';

const getResourceGroup = (type: string) => {
  if (type === 'Deployment' || type === 'ReplicaSet') return '.apps';
  if (type === 'Ingress') return '.networking.k8s.io';
  if (type === 'HPA') return '.autoscaling';
  return '';
};

/**
 * Handles 'kubectl apply -f <file>' commands.
 *
 * Logs the resources of matching types found on the canvas (Deployment, ReplicaSet, Pod,
 * Service, Ingress, HPA, PVC, ConfigMap, Secret) without modifying them; a manifest with
 * no recognized resources logs "No resources defined in the manifest."
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleApplyCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+apply\s+-f\s+(\S+)/i.exec(cmd.trim());
  if (!match) return false;

  const k8sResources = ctx.nodes.filter(n =>
    ['Deployment', 'ReplicaSet', 'Pod', 'Service', 'Ingress', 'HPA', 'PVC', 'ConfigMap', 'Secret'].includes(n.type)
  );

  if (k8sResources.length > 0) {
    k8sResources.forEach(n => {
      const typeLower = n.type.toLowerCase();
      const group = getResourceGroup(n.type);
      const label = n.data?.label || n.id;
      ctx.addActivityLog(`${typeLower}${group}/${label} created`);
    });
  } else {
    ctx.addActivityLog(`No resources defined in the manifest.`);
  }

  ctx.addActivityLog(`$ kubectl get pods -w`);
  ctx.addActivityLog(`${"NAME".padEnd(38)} READY   STATUS              RESTARTS   AGE`);

  return true;
};
