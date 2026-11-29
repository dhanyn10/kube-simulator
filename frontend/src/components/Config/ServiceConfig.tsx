import { useState } from 'react';
import { useFlowStore } from '@/store';
import { Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ServiceSettingsModal,
  type ServiceSettingsTab,
} from '@/components/Modals/ServiceSettingsModal';
import {
  ServicePortSection,
  ServiceSelectorSection,
  ServiceTargetPortSection,
  ServiceTypeSection,
  type ServiceSectionProps,
} from './ServiceConfigSections';

export { SERVICE_TYPE_OPTIONS } from './ServiceConfigSections';

export type ServiceConfigProps = ServiceSectionProps;

/**
 * Compact Service settings shown in the right sidebar.
 * The full editor lives in Service Settings with General and Exposure tabs.
 */
export const ServiceConfig = (props: ServiceConfigProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<ServiceSettingsTab>('general');

  const openSettings = (tab: ServiceSettingsTab) => {
    setSettingsTab(tab);
    setIsSettingsOpen(true);
  };

  return (
    <div className="space-y-4">
      <ServiceTypeSection {...props} />
      <ServicePortSection {...props} />
      <ServiceTargetPortSection {...props} />
      <ServiceSelectorSection {...props} />

      <button
        type="button"
        data-testid="service-show-more"
        onClick={() => openSettings('general')}
        className={cn(
          'w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border text-[11px] font-medium transition-all cursor-pointer',
          colorMode === 'dark'
            ? 'border-slate-700 hover:border-amber-500/50 hover:bg-amber-500/10 text-slate-300 hover:text-amber-400'
            : 'border-slate-300 hover:border-amber-500/50 hover:bg-amber-50 text-slate-600 hover:text-amber-700'
        )}
      >
        <Settings2 size={13} />
        <span>Show more</span>
      </button>

      <ServiceSettingsModal
        {...props}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={settingsTab}
      />
    </div>
  );
};
