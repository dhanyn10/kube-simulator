import { Globe, Route, SlidersHorizontal } from 'lucide-react';
import { SettingsModalShell, useSettingsTabs, type SettingsModalTab } from '@/components/Modals/SettingsModalShell';
import { IngressPathsForm } from '@/components/Config/IngressPathsForm';
import {
  IngressBackendSection,
  IngressClassSection,
  IngressEnvironmentSection,
  IngressHostSection,
  IngressTlsSection,
  IngressValidationSummary,
  type IngressSectionProps,
} from '@/components/Config/IngressConfigSections';

export type IngressSettingsTab = 'general' | 'paths';

interface IngressSettingsModalProps extends IngressSectionProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly initialTab?: IngressSettingsTab;
}

const TABS: ReadonlyArray<SettingsModalTab<IngressSettingsTab>> = [
  { value: 'general', label: 'General', icon: SlidersHorizontal, tabSubtitle: 'General configuration' },
  { value: 'paths', label: 'Paths', icon: Route, tabSubtitle: 'Routing paths' },
];

/** Unified Ingress settings dialog with General and Paths sections. */
export const IngressSettingsModal = ({
  isOpen,
  onClose,
  initialTab = 'general',
  ...sectionProps
}: IngressSettingsModalProps) => {
  const { activeTab, setActiveTab } = useSettingsTabs(isOpen, initialTab);

  const content =
    activeTab === 'general' ? (
      <>
        <IngressEnvironmentSection {...sectionProps} />
        <IngressHostSection {...sectionProps} />
        <IngressTlsSection {...sectionProps} />
        <IngressBackendSection {...sectionProps} />
        <IngressClassSection {...sectionProps} forceVisible />
        <IngressValidationSummary selectedNode={sectionProps.selectedNode} />
      </>
    ) : (
      <IngressPathsForm
        selectedNode={sectionProps.selectedNode}
        performUpdate={sectionProps.performUpdate}
        onSaved={() => setActiveTab('general')}
      />
    );

  return (
    <SettingsModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Ingress Settings"
      icon={Globe}
      iconColorClass="text-rose-400"
      accent="rose"
      tabs={TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      testIdPrefix="ingress"
    >
      {content}
    </SettingsModalShell>
  );
};
