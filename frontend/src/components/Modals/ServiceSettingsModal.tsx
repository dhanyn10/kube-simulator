import { Network, Server, SlidersHorizontal } from 'lucide-react';
import { SettingsModalShell, useSettingsTabs, type SettingsModalTab } from '@/components/Modals/SettingsModalShell';
import {
  ServiceGeneralSection,
  ServiceExposureSection,
  type ServiceSectionProps,
} from '@/components/Config/ServiceConfigSections';

export type ServiceSettingsTab = 'general' | 'exposure';

interface ServiceSettingsModalProps extends ServiceSectionProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly initialTab?: ServiceSettingsTab;
}

const TABS: ReadonlyArray<SettingsModalTab<ServiceSettingsTab>> = [
  { value: 'general', label: 'General', icon: SlidersHorizontal, tabSubtitle: 'General configuration' },
  { value: 'exposure', label: 'Exposure', icon: Network, tabSubtitle: 'Node access and traffic routing' },
];

/** Unified Service settings dialog with General and Exposure sections. */
export const ServiceSettingsModal = ({
  isOpen,
  onClose,
  initialTab = 'general',
  ...sectionProps
}: ServiceSettingsModalProps) => {
  const { activeTab, setActiveTab } = useSettingsTabs(isOpen, initialTab);
  const content = activeTab === 'general' ? <ServiceGeneralSection {...sectionProps} /> : <ServiceExposureSection {...sectionProps} />;

  return (
    <SettingsModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Service Settings"
      icon={Server}
      iconColorClass="text-amber-400"
      accent="amber"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      testIdPrefix="service"
    >
      {content}
    </SettingsModalShell>
  );
};
