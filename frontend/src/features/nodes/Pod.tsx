import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Box } from 'lucide-react';
import { BaseNode } from './BaseNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { PodConfigMapVars } from './PodConfigMapVars';
import { getAssignedWorker, WORKER_NODES } from '@/domain/k8s/workerNodeHelpers';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import { classNames } from '@/lib/utils';
import { usePodOverlapAutoCorrection } from './podSelfLayoutHelpers';
import { NodeMetricRow } from './NodeMetricRow';

/**
 * Pod node card: shows worker node assignment (when not stacked), image, restart policy,
 * CPU/memory resource rows (when limits set), and attached configmap vars.
 */
export const PodNode = memo((props: NodeProps) => {
  usePodOverlapAutoCorrection(props.id);

  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const { isStackedPod } = getPodReplicaInfo({
    ...data,
    type: data?.type || (props.type as K8sNodeData['type']) || 'Pod',
    parentId: props.parentId || data?.parentId,
  });

  const showImage = Boolean(data.displaySettings?.image !== false && data.image);
  const showRestart = Boolean(data.displaySettings?.restartPolicy !== false);
  const restartPolicy = data.restartPolicy || 'Always';
  const showResources = Boolean(data.displaySettings?.resources !== false && (data.cpuLimit || data.memoryLimit));
  const showNode = Boolean(!isStackedPod && data.displaySettings?.assignedNode !== false);
  const assignedWorker = getAssignedWorker(data, props.id);
  const workerInfo = WORKER_NODES[assignedWorker];

  return (
    <BaseNode {...props} data={data} title="Pod" icon={Box} color="cyan" id={props.id} type={props.type}>
      <div className="space-y-1 mt-1">
        {showNode && (
          <div className="flex justify-between items-center text-[9px] font-mono gap-1">
            <span className={colorMode === 'dark' ? "text-slate-500 shrink-0" : "text-slate-400 shrink-0"}>node:</span>
            <span
              className={classNames("font-bold truncate text-right min-w-0 font-mono", workerInfo.badgeText)}
              title={`Worker Node: ${workerInfo.name} (${workerInfo.ip})`}
            >
              {workerInfo.name}
            </span>
          </div>
        )}
        {showImage && (
          <div className="flex justify-between items-center text-[9px] font-mono gap-1">
            <span className={colorMode === 'dark' ? "text-slate-500 shrink-0" : "text-slate-400 shrink-0"}>image:</span>
            <span className="font-bold truncate text-right min-w-0 text-mat-cyan" title={data.image}>
              {data.image}
            </span>
          </div>
        )}
        {showRestart && (
          <div className="node-metric-row">
            <span className={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}>restart:</span>
            <span className="font-bold text-mat-cyan">{restartPolicy}</span>
          </div>
        )}
        {showResources && (
          <>
            {data.cpuLimit && (
              <NodeMetricRow
                label="cpu:"
                labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
                valueClassName="font-bold text-mat-cyan"
              >
                {data.cpuLimit}
              </NodeMetricRow>
            )}
            {data.memoryLimit && (
              <NodeMetricRow
                label="mem:"
                labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
                valueClassName="font-bold text-mat-cyan"
              >
                {data.memoryLimit}
              </NodeMetricRow>
            )}
          </>
        )}
        <PodConfigMapVars data={data} nodeId={props.id} />
      </div>
    </BaseNode>
  );
});
