import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Route } from 'lucide-react';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { useFlowStore } from '@/store';
import { classNames, DEFAULT_LOCAL_INGRESS_HOST } from '@/lib/utils';

/**
 * Ingress node card: displays path/ports info (via `hasMultiplePaths`), opens paths modal via config.
 */
const MAX_INGRESS_PATH_PREVIEW = 3;

const getPathPreviewKey = (path: any, index: number): string => [
  'ingress-path',
  path.id || 'no-id',
  path.path || '',
  path.serviceName || '',
  path.servicePort ?? '',
  index,
].join('-');

export const IngressNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const hasMultiplePaths = Array.isArray(data.ingressPaths) && data.ingressPaths.length > 1;
  const backendService = data.backendServiceName || data.ingressPaths?.[0]?.serviceName || '';
  const previewPaths = hasMultiplePaths
    ? data.ingressPaths!.slice(0, MAX_INGRESS_PATH_PREVIEW)
    : [];
  const hiddenPathCount = hasMultiplePaths
    ? Math.max(0, data.ingressPaths!.length - MAX_INGRESS_PATH_PREVIEW)
    : 0;

  return (
    <SimpleResourceNode {...props} title="Ingress" icon={Route} color="rose">
      {data.displaySettings?.host !== false && (
        <div className={classNames("text-[9px] font-mono", colorMode === 'dark' ? "text-slate-400" : "text-slate-500")}>
          host: {data.ingressHost || DEFAULT_LOCAL_INGRESS_HOST}
        </div>
      )}

      {data.displaySettings?.ingressClassName !== false && (
        <div className={classNames("text-[9px] font-mono", colorMode === 'dark' ? "text-slate-400" : "text-slate-500")}>
          class: <span className="font-semibold text-rose-400">{data.ingressClassName || 'nginx'}</span>
        </div>
      )}

      {data.displaySettings?.backendService !== false && backendService && (
        <div className={classNames("text-[9px] font-mono", colorMode === 'dark' ? "text-slate-400" : "text-slate-500")}>
          backend: <span className="font-semibold text-rose-400">{backendService}</span>
        </div>
      )}

      {data.displaySettings?.path !== false && (
        <div className="mt-1">
          <span className="text-[8px] uppercase font-bold text-slate-500">
            {hasMultiplePaths ? `Paths (${data.ingressPaths!.length})` : 'Path'}
          </span>
          {hasMultiplePaths ? (
            <div className="mt-0.5 space-y-0.5">
              {previewPaths.map((p: any, index: number) => (
                <div
                  key={getPathPreviewKey(p, index)}
                  className="text-[9px] font-mono text-rose-500 block truncate"
                >
                  {p.path}
                </div>
              ))}
              {hiddenPathCount > 0 && (
                <div className={classNames(
                  "text-[8px] italic",
                  colorMode === 'dark' ? "text-slate-500" : "text-slate-400"
                )}>
                  + {hiddenPathCount} more...
                </div>
              )}
            </div>
          ) : (
            <div className="text-[9px] font-mono mt-0.5 text-rose-500 block">
              {data.ingressPath || '/'}
            </div>
          )}
        </div>
      )}
    </SimpleResourceNode>
  );
});
