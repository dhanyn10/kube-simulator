import { useFlowStore } from '@/store';
import {
  ExternalTrafficPolicySection,
  EntryNodeSection,
} from './ServiceWorkerConfigSections';
import type { ServiceSectionProps } from './serviceSectionHelpers';
import { ServiceSelectorSection, ServiceTypeSection } from './ServiceBasicSections';
import {
  ServiceNodePortSection,
  ServicePortSection,
  ServiceTargetPortSection,
} from './ServicePortSections';
import {
  ServiceHeadlessSection,
  ServiceValidationSummary,
} from './ServiceHeadlessSections';

export { SERVICE_TYPE_OPTIONS } from './serviceSectionHelpers';
export type { ServiceSectionProps } from './serviceSectionHelpers';
export { HeadlessRecommendationBanner, ServiceValidationSummary, ServiceHeadlessSection } from './ServiceHeadlessSections';
export { ServiceTypeSection, ServiceSelectorSection } from './ServiceBasicSections';
export { ServicePortSection, ServiceTargetPortSection, ServiceNodePortSection } from './ServicePortSections';

interface ServiceCoreSectionsProps extends ServiceSectionProps {
  readonly showHeadlessBanner?: boolean;
}

/** Core fields shared by the compact sidebar and the modal General tab. */
export const ServiceCoreSections = ({ showHeadlessBanner, ...props }: ServiceCoreSectionsProps) => (
  <>
    <ServiceTypeSection {...props} />
    {showHeadlessBanner && <ServiceHeadlessSection {...props} />}
    <ServicePortSection {...props} />
    <ServiceTargetPortSection {...props} />
    <ServiceSelectorSection {...props} />
  </>
);

export const ServiceGeneralSection = (props: ServiceSectionProps) => (
  <>
    <ServiceCoreSections {...props} showHeadlessBanner />
    <ServiceValidationSummary selectedNode={props.selectedNode} />
  </>
);

export const ServiceExposureSection = (props: ServiceSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = props.selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  if (currentServiceType !== 'NodePort' && currentServiceType !== 'LoadBalancer') return null;

  return (
    <>
      <ServiceNodePortSection {...props} />
      <ExternalTrafficPolicySection
        data={data}
        colorMode={colorMode}
        performUpdate={props.performUpdate}
        toggleVisibility={props.toggleVisibility}
        toggleYaml={props.toggleYaml}
      />
      {currentServiceType === 'NodePort' && (
        <EntryNodeSection
          data={data}
          colorMode={colorMode}
          performUpdate={props.performUpdate}
          toggleVisibility={props.toggleVisibility}
        />
      )}
    </>
  );
};
