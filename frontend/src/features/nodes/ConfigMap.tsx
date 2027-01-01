import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Settings } from 'lucide-react';
import { BaseNode } from './BaseNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';

const MAX_CONFIG_MAP_PREVIEW = 3;

/**
 * ConfigMap node card: renders attached config map vars (keys/values) below the node
 * when `displaySettings.data !== false` and the config has entries.
 */
export const ConfigMapNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const configData = data.configData ?? [];
  const hiddenCount = Math.max(0, configData.length - MAX_CONFIG_MAP_PREVIEW);

  return (
    <BaseNode {...props} data={data} title="ConfigMap" icon={Settings} color="teal" id={props.id} type={props.type}>
      {data.displaySettings?.data !== false && configData.length > 0 && (
        <div className={classNames("mt-2 pt-1 border-t", colorMode === 'dark' ? "border-slate-700/30" : "border-slate-200")}>
          <div className={classNames(
            "text-[8px] font-bold uppercase tracking-tighter mb-1",
            colorMode === 'dark' ? "text-teal-500" : "text-teal-600"
          )}>
            Data ({configData.length})
          </div>
          <div className="space-y-0.5">
            {configData.slice(0, MAX_CONFIG_MAP_PREVIEW).map((item, index) => (
              <div
                key={`config-map-item-${item.key}-${index}`}
                className={classNames("text-[9px] font-mono truncate", colorMode === 'dark' ? "text-slate-400" : "text-slate-600")}
              >
                <span className={classNames(colorMode === 'dark' ? "text-teal-500/80" : "text-teal-600/90")}>{item.key}:</span> {item.value}
              </div>
            ))}
            {hiddenCount > 0 && (
              <div className={classNames("text-[8px] italic", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>
                + {hiddenCount} more...
              </div>
            )}
          </div>
        </div>
      )}
    </BaseNode>
  );
});
