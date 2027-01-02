import type { K8sSecretItem } from '@/types';
import { sanitizeConfigKey } from '@/lib/configKey';
import { sanitizeSlug } from '@/lib/utils';
import type { ComponentOption } from '@/types/formTypes';
import { buildSecretItem, syncNodesSecret } from './secretModalHelpers';

interface BuildSecretSaveItemParams {
  readonly nodes: any[];
  readonly dataItems: readonly any[];
  readonly activeItem: K8sSecretItem | null;
  readonly initialSecret?: K8sSecretItem | null;
  readonly secretId: string;
  readonly secretName: string;
  readonly secretType: string;
  readonly attachedComponents: readonly ComponentOption[];
  readonly currentProfileName: string;
  readonly updateNodeData: (id: string, data: any) => void;
}

export function buildSecretModalSaveItem({
  nodes,
  dataItems,
  activeItem,
  initialSecret,
  secretId,
  secretName,
  secretType,
  attachedComponents,
  currentProfileName,
  updateNodeData,
}: BuildSecretSaveItemParams): K8sSecretItem {
  const validData = dataItems
    .map((item: any) => ({ key: sanitizeConfigKey(item.key), value: item.value }))
    .filter((item) => item.key !== '');
  const targetId = activeItem?.id || initialSecret?.id || secretId || `secret-${Date.now()}`;
  const trimmedName = secretName?.trim();
  const effectiveName = trimmedName ? sanitizeSlug(trimmedName) : targetId;
  const oldSecName = initialSecret?.name || activeItem?.name;

  const hasAttached = attachedComponents.length > 0;
  const targetResName = hasAttached ? attachedComponents.map((c) => c.label).join(', ') : '';
  const targetResType = hasAttached ? attachedComponents[0].type : undefined;

  const secretItem: K8sSecretItem = {
    ...buildSecretItem(targetId, effectiveName, secretType, validData),
    profileName: activeItem?.profileName || currentProfileName,
    resourceName: targetResName,
    resourceType: targetResType,
  };

  const attachedIds = new Set(attachedComponents.map((c) => c.id));
  syncNodesSecret(nodes, targetId, secretItem.name, oldSecName, secretItem, attachedIds, updateNodeData);

  return secretItem;
}
