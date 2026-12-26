import React from 'react';
import { Shield, Settings, Lock, Gauge } from 'lucide-react';
import { ArrowsFromAxisHorizontalIcon, ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { useFlowStore } from '@/store';
import { getPodQoSClass } from '@/lib/utils';

interface ConfigMapBadgeProps {
  readonly configMaps?: readonly any[];
  readonly nodeId?: string;
  readonly nodeLabel: string;
}

export const ConfigMapBadge: React.FC<ConfigMapBadgeProps> = ({ configMaps, nodeId, nodeLabel }) => {
  const setConfigMapModalTargetNode = useFlowStore((state) => state.setConfigMapModalTargetNode);

  if (!configMaps || configMaps.length === 0) return null;

  const count = configMaps.length;
  const isMultiple = count > 1;
  const firstCm = configMaps[0];
  const title = isMultiple
    ? `ConfigMaps (${count}): ${configMaps.map((cm) => cm.name || cm.id || 'Unnamed').join(', ')}`
    : `ConfigMap: ${firstCm.name || firstCm.id || 'Unnamed'}`;
  const ariaLabel = isMultiple
    ? `Inspect ConfigMaps (${count})`
    : `Inspect ConfigMap ${firstCm.name || firstCm.id || 'Unnamed'}`;

  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!nodeId) return;
    setConfigMapModalTargetNode({
      id: nodeId,
      label: nodeLabel,
      initialItem: firstCm,
      ...(isMultiple ? { initialViewMode: 'list' as const } : {}),
    });
  };

  return (
    <button
      type="button"
      className="node-attached-badge-surface node-attached-badge-configmap relative border-0 outline-none flex items-center justify-center cursor-pointer"
      title={title}
      aria-label={ariaLabel}
      onClick={handleClick}
    >
      <Settings size={11} />
      {isMultiple && (
        <span
          className="node-attached-count-badge"
          data-testid="configmap-count-badge"
        >
          {count}
        </span>
      )}
    </button>
  );
};

interface BadgeListProps {
  readonly items?: readonly any[];
  readonly nodeId?: string;
  readonly nodeLabel: string;
}

export const RoleBadges: React.FC<BadgeListProps> = ({ items, nodeId, nodeLabel }) => {
  const setRoleModalTargetNode = useFlowStore((state) => state.setRoleModalTargetNode);
  return (
    <>
      {items?.map((role: any) => {
        const usersText = role.assignedUsers && role.assignedUsers.length > 0
          ? ` (Users: ${role.assignedUsers.join(', ')})`
          : '';
        return (
          <button
            type="button"
            key={role.id || role.name}
            className="node-attached-badge-surface node-attached-badge-role border-0 outline-none flex items-center justify-center cursor-pointer"
            title={`Role: ${role.name}${usersText}`}
            aria-label={`Inspect Role ${role.name}`}
            onClick={(event) => {
              event.stopPropagation();
              if (nodeId) {
                setRoleModalTargetNode({ id: nodeId, label: nodeLabel, initialItem: role });
              }
            }}
          >
            <Shield size={11} />
          </button>
        );
      })}
    </>
  );
};

export const SecretBadges: React.FC<BadgeListProps> = ({ items, nodeId, nodeLabel }) => {
  const setSecretModalTargetNode = useFlowStore((state) => state.setSecretModalTargetNode);
  return (
    <>
      {items?.map((sec: any, idx: number) => (
        <button
          type="button"
          key={`attached-secret-${sec.id || sec.name || idx}`}
          className="node-attached-badge-surface node-attached-badge-secret border-0 outline-none flex items-center justify-center cursor-pointer"
          title={`Secret: ${sec.name || sec.id || 'Unnamed'}`}
          aria-label={`Inspect Secret ${sec.name || sec.id || 'Unnamed'}`}
          onClick={(event) => {
            event.stopPropagation();
            if (nodeId) {
              setSecretModalTargetNode({ id: nodeId, label: nodeLabel, initialItem: sec });
            }
          }}
        >
          <Lock size={11} />
        </button>
      ))}
    </>
  );
};

export const ResourceLimitBadges: React.FC<BadgeListProps> = ({ items, nodeId, nodeLabel }) => {
  const setResourceLimitModalTargetNode = useFlowStore((state) => state.setResourceLimitModalTargetNode);
  return (
    <>
      {items?.map((res: any) => {
        const qos = getPodQoSClass(res);
        const details = ` [QoS: ${qos}] (CPU: ${res.cpuRequest || '500m'} / ${res.cpuLimit || '1000m'} | Mem: ${res.memoryRequest || '256Mi'} / ${res.memoryLimit || '512Mi'})`;
        return (
          <button
            type="button"
            key={res.id || res.name}
            className="node-attached-badge-surface node-attached-badge-resource-limit border-0 outline-none flex items-center justify-center cursor-pointer"
            title={`Resource Limit: ${res.name}${details}`}
            aria-label={`Inspect Resource Limit ${res.name}`}
            onClick={(event) => {
              event.stopPropagation();
              if (nodeId) {
                setResourceLimitModalTargetNode({ id: nodeId, label: nodeLabel, initialItem: res });
              }
            }}
          >
            <Gauge size={11} />
          </button>
        );
      })}
    </>
  );
};

export const HpaBadges: React.FC<BadgeListProps> = ({ items, nodeId, nodeLabel }) => {
  const setHpaModalTargetNode = useFlowStore((state) => state.setHpaModalTargetNode);
  return (
    <>
      {items?.map((hpa: any) => {
        const details = (hpa.minReplicas !== undefined && hpa.maxReplicas !== undefined && hpa.targetCPU !== undefined)
          ? ` (Min: ${hpa.minReplicas}, Max: ${hpa.maxReplicas}, CPU: ${hpa.targetCPU}%)`
          : '';
        return (
          <button
            type="button"
            key={hpa.id || hpa.name}
            className="node-attached-badge-surface node-attached-badge-hpa border-0 outline-none flex items-center justify-center cursor-pointer"
            title={`HPA: ${hpa.name}${details}`}
            aria-label={`Inspect HPA ${hpa.name}`}
            onClick={(event) => {
              event.stopPropagation();
              if (nodeId) {
                setHpaModalTargetNode({ id: nodeId, label: nodeLabel, initialItem: hpa });
              }
            }}
          >
            <ArrowsFromAxisHorizontalIcon size={11} />
          </button>
        );
      })}
    </>
  );
};

export const VpaBadges: React.FC<BadgeListProps> = ({ items, nodeId, nodeLabel }) => {
  const setVpaModalTargetNode = useFlowStore((state) => state.setVpaModalTargetNode);
  return (
    <>
      {items?.map((vpa: any) => {
        const modeSuffix = vpa.updateMode ? ` (Mode: ${vpa.updateMode})` : '';
        return (
          <button
            type="button"
            key={vpa.id || vpa.name}
            className="node-attached-badge-surface node-attached-badge-vpa border-0 outline-none flex items-center justify-center cursor-pointer"
            title={`VPA: ${vpa.name}${modeSuffix}`}
            aria-label={`Inspect VPA ${vpa.name}`}
            onClick={(event) => {
              event.stopPropagation();
              if (nodeId) {
                setVpaModalTargetNode({ id: nodeId, label: nodeLabel, initialItem: vpa });
              }
            }}
          >
            <ArrowsFromAxisVerticalIcon size={11} />
          </button>
        );
      })}
    </>
  );
};
