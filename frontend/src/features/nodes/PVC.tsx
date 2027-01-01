import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { HardDrive, AlertTriangle } from 'lucide-react';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { NodeMetricRow } from './NodeMetricRow';

const getPvcAccessLabel = (accessMode?: K8sNodeData['accessMode']): string => {
  if (accessMode === 'ReadOnlyMany') return 'ROX';
  if (accessMode === 'ReadWriteMany') return 'RWX';
  if (accessMode === 'ReadWriteOncePod') return 'RWOP';
  return 'RWO';
};

/**
 * PersistentVolumeClaim node card: shows storage request, access mode text (RWO/RWOP/ROX/RWX),
 * and status (Bound / Multi-Attach Error with pulse animation).
 */
export const PVCNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const displaySettings = data.displaySettings;
  const isBound = data.pvcStatus === 'Bound';
  const isMultiAttachError = data.pvcStatus === 'Multi-Attach Error';
  const showStatus = displaySettings?.status !== false;
  const showCapacity = displaySettings?.capacity !== false;
  const showAccess = displaySettings?.access !== false;
  const showStorageClass = displaySettings?.storageClass !== false && Boolean(data.storageClass);
  const accessText = getPvcAccessLabel(data.accessMode);

  let statusBadgeStyle = "bg-amber-500/20 text-amber-500 border border-amber-500/30 animate-pulse";
  if (isMultiAttachError) {
    statusBadgeStyle = "bg-red-500/20 text-red-500 border border-red-500/30 animate-pulse";
  } else if (isBound) {
    statusBadgeStyle = "bg-emerald-500/20 text-emerald-500 border border-emerald-500/30";
  }

  return (
    <SimpleResourceNode {...props} title="PVC" icon={HardDrive} color="orange">
      {showStatus && (
        <div className="flex items-center gap-1.5 mb-1.5">
          <div className={classNames(
            "px-1.5 py-0.5 rounded-full text-[7px] font-bold uppercase tracking-wider",
            statusBadgeStyle
          )}>
            {data.pvcStatus || 'Pending'}
          </div>
        </div>
      )}
      {(showCapacity || showAccess) && (
        <div className="space-y-1.5 mt-1">
          {showCapacity && (
            <NodeMetricRow
              label="capacity:"
              labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
              valueClassName="text-orange-500 font-bold"
            >
              {data.storageCapacity || '1Gi'}
            </NodeMetricRow>
          )}
          {showAccess && (
            <NodeMetricRow
              label="access:"
              labelClassName={colorMode === 'dark' ? "text-slate-500" : "text-slate-400"}
              valueClassName={classNames(
                "font-bold flex items-center gap-1",
                isMultiAttachError ? "text-red-500 animate-pulse" : "text-orange-500"
              )}
              valueTitle={data.accessMode || 'ReadWriteOnce'}
            >
              {accessText}
              {isMultiAttachError && <AlertTriangle size={10} className="text-red-500 shrink-0" />}
            </NodeMetricRow>
          )}
        </div>
      )}

      {showStorageClass && (
        <div className={classNames("mt-auto pt-2 border-t", colorMode === 'dark' ? "border-slate-800" : "border-slate-100")}>
          <span className={classNames("text-[8px] uppercase font-bold", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>Storage Class</span>
          <div className="text-[9px] font-mono mt-0.5 text-orange-500 break-all">{data.storageClass}</div>
        </div>
      )}
    </SimpleResourceNode>
  );
});
