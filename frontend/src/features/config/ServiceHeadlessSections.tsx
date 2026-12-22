import { useFlowStore } from '@/store';
import { AlertTriangle } from 'lucide-react';
import { ValidationSummary } from '@/features/ui/ValidationSummary';
import { classNames } from '@/lib/utils';
import {
  buildServiceSelectorOptions,
  collectServiceIssues,
  isTargetStatefulSet,
} from './serviceSectionHelpers';

export const HeadlessRecommendationBanner = ({
  colorMode,
  targetSelector,
  onSwitchToHeadless,
}: {
  colorMode: string;
  targetSelector: string;
  onSwitchToHeadless: () => void;
}) => (
  <div
    data-testid="headless-recommendation-banner"
    className={classNames(
      'p-2.5 rounded-lg border text-xs leading-tight flex flex-col gap-2',
      colorMode === 'dark'
        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
        : 'bg-amber-50 border-amber-200 text-amber-800'
    )}
  >
    <div className="flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
      <div className="space-y-1">
        <div className="font-semibold text-xs">Headless Service Recommendation</div>
        <p className="text-[11px] opacity-90 leading-relaxed font-sans">
          Targeting StatefulSet &quot;{targetSelector}&quot;. StatefulSets require a Headless Service (clusterIP: None) for pod ordinal DNS resolution.
        </p>
      </div>
    </div>
    <button
      type="button"
      data-testid="switch-to-headless-btn"
      onClick={onSwitchToHeadless}
      className={classNames(
        'self-start px-2.5 py-1 rounded text-[11px] font-semibold transition-colors border shadow-sm',
        colorMode === 'dark'
          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-500/40'
          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
      )}
    >
      Switch to Headless Mode
    </button>
  </div>
);

/** Compact pre-deploy checklist shown at the bottom of Service Settings. */
export const ServiceValidationSummary = ({ selectedNode }: { readonly selectedNode: any }) => {
  const nodes = useFlowStore((state) => state.nodes);
  const issues = collectServiceIssues(selectedNode.data, nodes);

  return (
    <ValidationSummary
      testId="service-validation-summary"
      resourceLabel="Service"
      issueKeyPrefix="service-issue"
      issues={issues}
    />
  );
};

interface ServiceHeadlessSectionProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

export const ServiceHeadlessSection = ({ selectedNode, performUpdate }: ServiceHeadlessSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const data = selectedNode.data;
  const currentServiceType = data.serviceType || 'ClusterIP';
  const availableOptions = buildServiceSelectorOptions(selectedNode, nodes, currentServiceType);

  if (!isTargetStatefulSet(data.selector || '', availableOptions, nodes) || currentServiceType === 'Headless') {
    return null;
  }

  return (
    <HeadlessRecommendationBanner
      colorMode={colorMode}
      targetSelector={data.selector || ''}
      onSwitchToHeadless={() => performUpdate({ serviceType: 'Headless' })}
    />
  );
};
