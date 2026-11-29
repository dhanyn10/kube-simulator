import { useState } from 'react';
import { useFlowStore } from '@/store';
import { Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IngressSettingsModal } from '@/components/Modals/IngressSettingsModal';
import {
  IngressBackendSection,
  IngressClassSection,
  IngressPathSection,
  type IngressSectionProps,
} from '@/components/Config/IngressConfigSections';

type IngressConfigProps = IngressSectionProps;

/**
 * Compact Ingress settings shown in the right sidebar.
 * Environment and Host live in the expanded dialog reached via "Show more".
 */
export const IngressConfig = (props: IngressConfigProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  return (
    <div className="space-y-4">
      <IngressBackendSection {...props} />
      <IngressClassSection {...props} />
      <IngressPathSection {...props} />

      <button
        type="button"
        data-testid="ingress-show-more"
        onClick={() => setIsSettingsOpen(true)}
        className={cn(
          'w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border text-[11px] font-medium transition-all cursor-pointer',
          colorMode === 'dark'
            ? 'border-slate-700 hover:border-rose-500/50 hover:bg-rose-500/10 text-slate-300 hover:text-rose-400'
            : 'border-slate-300 hover:border-rose-500/50 hover:bg-rose-50 text-slate-600 hover:text-rose-700'
        )}
      >
        <Settings2 size={13} />
        <span>Show more</span>
      </button>

      <IngressSettingsModal
        {...props}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
};
