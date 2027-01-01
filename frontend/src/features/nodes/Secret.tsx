import { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Lock } from 'lucide-react';
import { SimpleResourceNode } from './SimpleResourceNode';
import { K8sNodeData } from '@/types';
import { getSecretNodeItems, SecretNodeEntry } from '@/features/canvas/secretNodeHelpers';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';

/**
 * Secret node card: shows secretData entries or falls back to configData when secretData is empty/absent.
 */
const MASKED_SECRET_VALUE = '••••••';

export const SecretNode = memo((props: NodeProps) => {
  const data = props.data as unknown as K8sNodeData;
  const colorMode = useFlowStore((state) => state.colorMode);
  const showSecretValues = useFlowStore((state) => state.showSecretValues);
  const secretItems = getSecretNodeItems(data);
  const usesLegacyConfigData =
    !(Array.isArray(data.secretData) && data.secretData.length > 0) &&
    secretItems.length > 0;

  return (
    <SimpleResourceNode {...props} title="Secret" icon={Lock} color="rose">
      {data.displaySettings?.data !== false && secretItems.length > 0 && (
        <div className={classNames("mt-2 pt-1 border-t", colorMode === 'dark' ? "border-slate-700/40" : "border-slate-200")}>
          <div className={classNames("text-[8px] font-bold uppercase tracking-tighter mb-1 flex items-center gap-1", colorMode === 'dark' ? "text-rose-400" : "text-rose-600")}>
            <span>Secrets ({secretItems.length})</span>
            {usesLegacyConfigData && (
              <span
                data-testid="secret-legacy-source"
                title="Entries loaded from legacy configData fallback"
                className={classNames(
                  "text-[7px] font-medium normal-case tracking-normal px-1 rounded border",
                  colorMode === 'dark'
                    ? "text-slate-400 border-slate-600/60"
                    : "text-slate-500 border-slate-300"
                )}
              >
                configData fallback
              </span>
            )}
          </div>
          <div className="space-y-0.5">
            {secretItems.slice(0, 3).map((item: SecretNodeEntry, index: number) => (
              <div
                key={`secret-item-${item.key}-${index}`}
                className={classNames("text-[9px] font-mono truncate", colorMode === 'dark' ? "text-slate-400" : "text-slate-600")}
              >
                <span className={classNames(colorMode === 'dark' ? "text-rose-400/90" : "text-rose-600/90")}>{item.key}:</span>{' '}
                <span>{showSecretValues ? item.value : MASKED_SECRET_VALUE}</span>
              </div>
            ))}
            {secretItems.length > 3 && (
              <div className={classNames("text-[8px] italic", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")}>
                + {secretItems.length - 3} more...
              </div>
            )}
          </div>
        </div>
      )}
    </SimpleResourceNode>
  );
});
