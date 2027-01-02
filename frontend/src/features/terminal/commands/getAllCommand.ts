import { getPodDisplayStatus } from '../log/nodeLookup';
import { CommandContext, getNodeData } from '../commandContext';
import { DEFAULT_LOCAL_INGRESS_HOST } from '@/lib/utils';
import { HPA_DEFAULT_MAX_REPLICAS, HPA_DEFAULT_MIN_REPLICAS, HPA_DEFAULT_TARGET_CPU } from '@/domain/k8s/hpaConfig';
import { resolveEffectiveHpaItem } from '@/domain/k8s/autoscalingOverrides';

/**
 * Handles 'kubectl get all' — prints a combined status table of pods, deployments,
 * services, ingresses, HPA (both standalone and attached), statefulsets, namespaces,
 * and persistentvolumeclaims found on the canvas.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes, isSimulating, logging).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleGetAllCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+get\s+all$/i.exec(cmd.trim());
  if (!match) return false;

  ctx.addActivityLog(`${"NAME".padEnd(38)} READY   STATUS              RESTARTS   AGE`);

  const pods = ctx.nodes.filter(n => n.type === 'Pod');
  pods.forEach(p => {
    const name = p.data.label || p.id;
    const { ready, displayStatus } = getPodDisplayStatus(getNodeData(p).status, ctx.isSimulating);
    ctx.addActivityLog(`pod/${String(name).padEnd(34)} ${ready.padEnd(7)} ${displayStatus.padEnd(19)} 0          1m`);
  });

  const deploys = ctx.nodes.filter(n => n.type === 'Deployment');
  if (deploys.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} READY   UP-TO-DATE   AVAILABLE   AGE`);
    deploys.forEach(d => {
      const name = d.data.label || d.id;
      const replicas = d.data.replicas || 1;
      const status = ctx.isSimulating ? `${replicas}/${replicas}` : `0/${replicas}`;
      ctx.addActivityLog(`deployment.apps/${String(name).padEnd(22)} ${status.padEnd(7)} ${String(replicas).padEnd(12)} ${String(ctx.isSimulating ? replicas : 0).padEnd(11)} 2m`);
    });
  }

  const svcs = ctx.nodes.filter(n => n.type === 'Service');
  if (svcs.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)      AGE`);
    svcs.forEach(s => {
      const name = s.data.label || s.id;
      const port = s.data.port || 80;
      ctx.addActivityLog(`service/${String(name).padEnd(30)} ClusterIP   10.96.4.52   <none>        ${port}/TCP   3m`);
    });
  }

  const ingresses = ctx.nodes.filter(n => n.type === 'Ingress');
  if (ingresses.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} CLASS    HOSTS           ADDRESS   PORTS   AGE`);
    ingresses.forEach(i => {
      const name = i.data.label || i.id;
      const host = getNodeData(i).ingressHost || DEFAULT_LOCAL_INGRESS_HOST;
      ctx.addActivityLog(`ingress.networking.k8s.io/${String(name).padEnd(12)} nginx    ${host.padEnd(15)}           80      4m`);
    });
  }

  const hpas = ctx.nodes.filter(n => n.type === 'HPA');
  const attachedHpas: { name: string; owner: string; min: number; max: number }[] = [];
  ctx.nodes.forEach(n => {
    const effectiveHpa = resolveEffectiveHpaItem(n.data?.hpas);
    if (effectiveHpa) {
      attachedHpas.push({
        name: effectiveHpa.name,
        owner: getNodeData(n).label || n.id,
        min: effectiveHpa.minReplicas || HPA_DEFAULT_MIN_REPLICAS,
        max: effectiveHpa.maxReplicas || HPA_DEFAULT_MAX_REPLICAS,
      });
    }
  });

  if (hpas.length > 0 || attachedHpas.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} REFERENCE               TARGETS         MINPODS   MAXPODS   REPLICAS   AGE`);
    hpas.forEach(h => {
      const name = h.data.label || h.id;
      ctx.addActivityLog(`horizontalpodautoscaler.autoscaling/${String(name).padEnd(2)} Deployment/api-dep     12%/${HPA_DEFAULT_TARGET_CPU}%         ${h.data.minReplicas || HPA_DEFAULT_MIN_REPLICAS}         ${h.data.maxReplicas || HPA_DEFAULT_MAX_REPLICAS}        3          5m`);
    });
    attachedHpas.forEach(ah => {
      ctx.addActivityLog(`horizontalpodautoscaler.autoscaling/${String(ah.name).padEnd(2)} Deployment/${ah.owner.padEnd(10)} 12%/${HPA_DEFAULT_TARGET_CPU}%         ${ah.min}         ${ah.max}        3          5m`);
    });
  }

  const statefulSets = ctx.nodes.filter(node => node.type === 'StatefulSet');
  if (statefulSets.length > 0) {
    ctx.addActivityLog(`\n${"NAME".padEnd(38)} READY   UP-TO-DATE   AVAILABLE   AGE`);
    statefulSets.forEach(statefulSet => {
      const name = statefulSet.data.label || statefulSet.id;
      const replicas = statefulSet.data?.replicas || 1;
      ctx.addActivityLog(`${String(name).padEnd(38)} ${String(ctx.isSimulating ? replicas : 0).padEnd(7)} ${String(replicas).padEnd(12)} ${String(replicas).padEnd(11)} 2m`);
    });
  }

  const namespaces = ctx.nodes.filter(node => node.type === 'Namespace');
  if (namespaces.length > 0) {
    ctx.addActivityLog(`\n${'NAME'.padEnd(38)} STATUS`);
    namespaces.forEach(namespaceNode => {
      const name = namespaceNode.data.label || namespaceNode.id;
      ctx.addActivityLog(`${String(name).padEnd(38)} ${String(namespaceNode.data?.status || 'Active')}`);
    });
  }

  const pvcs = ctx.nodes.filter(node => node.type === 'PVC');
  if (pvcs.length > 0) {
    ctx.addActivityLog(`\n${'NAME'.padEnd(38)} SIZE    STATUS    ACCESSMODES`);
    pvcs.forEach(pvcNode => {
      const name = pvcNode.data.label || pvcNode.id;
      const size = String((pvcNode.data as any)?.storageCapacity || (pvcNode.data as any)?.size || '-');
      const status = String((pvcNode.data as any)?.pvcStatus || '-');
      const modes = Array.isArray((pvcNode.data as any)?.accessMode) ? (pvcNode.data as any).accessMode.join(',') : '-';
      ctx.addActivityLog(`${String(name).padEnd(38)} ${size.padEnd(8)} ${status.padEnd(9)} ${modes}`);
    });
  }

  return true;
};
