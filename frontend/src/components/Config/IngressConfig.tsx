import { useState } from 'react';
import { useFlowStore } from '@/store';
import { Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  IngressSettingsModal,
  type IngressSettingsTab,
} from '@/components/Modals/IngressSettingsModal';
import {
  IngressBackendSection,
  IngressClassSection,
  IngressPathSection,
  type IngressSectionProps,
} from '@/components/Config/IngressConfigSections';

type IngressConfigProps = IngressSectionProps;

/**
 * Compact Ingress settings shown in the right sidebar.
 * The full editor lives in Ingress Settings with General and Paths tabs.
 */
export const IngressConfig = (props: IngressConfigProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<IngressSettingsTab>('general');

  const openSettings = (tab: IngressSettingsTab) => {
    setSettingsTab(tab);
    setIsSettingsOpen(true);
  };

  return (
    <div className="space-y-4">
      <IngressBackendSection {...props} />
      <IngressClassSection {...props} />
      <IngressPathSection {...props} onOpenPathsSettings={() => openSettings('paths')} />

      <button
        type="button"
        data-testid="ingress-show-more"
        onClick={() => openSettings('general')}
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
        initialTab={settingsTab}
      />
    </div>
  );
};
