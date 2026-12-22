import { useFlowStore } from '@/store';
import { Box, Server } from 'lucide-react';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import {
  buildServiceSelectorOptions,
  resolveActiveIngressTargets,
} from './serviceSectionHelpers';
import type { ServiceSectionProps } from './serviceSectionHelpers';
import {
  ServiceSelectorDropdown,
  ServiceTypeDropdown,
} from './ServiceDropdownControls';

export const ServiceTypeSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml }: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';

  return (
    <ConfigSection
      title="Service Type"
      icon={Server}
      isVisible={data.displaySettings?.serviceType}
      onToggle={() => toggleVisibility('serviceType')}
      isYamlEnabled={data.yamlSettings?.serviceType}
      onYamlToggle={() => toggleYaml('serviceType')}
    >
      <ServiceTypeDropdown
        currentServiceType={currentServiceType}
        colorMode={colorMode}
        performUpdate={performUpdate}
      />
    </ConfigSection>
  );
};

export const ServiceSelectorSection = ({ selectedNode, performUpdate, toggleVisibility, toggleYaml }: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  const availableOptions = buildServiceSelectorOptions(selectedNode, nodes, currentServiceType);
  if (availableOptions.length === 0) return null;

  const activeIngressTargets = resolveActiveIngressTargets(data, currentServiceType, availableOptions);
  const currentSelector = data.selector || '';
  const title =
    currentServiceType === 'LoadBalancer' &&
    (activeIngressTargets.length > 0 ||
      availableOptions.some((opt) => opt.category === 'INGRESS' && opt.label === currentSelector))
      ? 'Routing Target'
      : 'Selector (app)';

  return (
    <ConfigSection
      title={title}
      icon={Box}
      isVisible={data.displaySettings?.selector}
      onToggle={() => toggleVisibility('selector')}
      isYamlEnabled={data.yamlSettings?.selector}
      onYamlToggle={() => toggleYaml('selector')}
      disableYamlToggle={!data.selector}
    >
      <ServiceSelectorDropdown
        availableOptions={availableOptions}
        activeIngressTargets={activeIngressTargets}
        currentSelector={currentSelector}
        data={data}
        colorMode={colorMode}
        performUpdate={performUpdate}
      />
    </ConfigSection>
  );
};
