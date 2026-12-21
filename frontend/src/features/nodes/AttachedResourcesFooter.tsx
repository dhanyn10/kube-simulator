import React from 'react';
import type { K8sNodeData } from '@/types';
import {
  ConfigMapBadge,
  RoleBadges,
  SecretBadges,
  ResourceLimitBadges,
  HpaBadges,
  VpaBadges,
} from './AttachedResourceBadges';

export interface AttachedResourcesFooterProps {
  readonly data: K8sNodeData;
  readonly nodeId?: string;
}

/**
 * Reusable Card Footer component for rendering attached resources
 * (Roles, ConfigMaps, Secrets, HPAs, ResourceLimits) on canvas nodes.
 * Allows direct 1-click inspection and editing of attached configurations.
 */
export const AttachedResourcesFooter: React.FC<AttachedResourcesFooterProps> = ({ data, nodeId }) => {
  const hasAttached = Boolean(
    (data.roles && data.roles.length > 0) ||
    (data.configMaps && data.configMaps.length > 0) ||
    (data.secrets && data.secrets.length > 0) ||
    (data.hpas && data.hpas.length > 0) ||
    (data.vpas && data.vpas.length > 0) ||
    (data.resourceLimits && data.resourceLimits.length > 0)
  );

  if (!hasAttached) return null;

  const nodeLabel = (data.label as string) || nodeId || '';

  return (
    <div className="node-attached-footer" data-testid="node-attached-footer">
      <RoleBadges items={data.roles} nodeId={nodeId} nodeLabel={nodeLabel} />
      <ConfigMapBadge
        configMaps={data.configMaps}
        nodeId={nodeId}
        nodeLabel={nodeLabel}
      />
      <SecretBadges items={data.secrets} nodeId={nodeId} nodeLabel={nodeLabel} />
      <ResourceLimitBadges items={data.resourceLimits} nodeId={nodeId} nodeLabel={nodeLabel} />
      <HpaBadges items={data.hpas} nodeId={nodeId} nodeLabel={nodeLabel} />
      <VpaBadges items={data.vpas} nodeId={nodeId} nodeLabel={nodeLabel} />
    </div>
  );
};
