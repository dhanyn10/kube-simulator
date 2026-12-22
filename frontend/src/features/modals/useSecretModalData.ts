import { useState, useEffect, useMemo } from 'react';
import { useFlowStore } from '@/store';
import type { K8sSecretItem } from '@/types';
import type { ComponentOption } from '@/features/ui/formTypes';
import {
  OverviewItem,
  extractAllOverviewItems,
  filterOverviewItems,
} from '@/features/workload/attachedResourceOverviewHelpers';
import {
  findAllAttachedSecretComponents,
  getAvailableWorkloadComponents,
  appendTargetComponentOption,
  extractUniqueRawItems,
} from './secretModalHelpers';

export interface UseSecretModalDataParams {
  readonly isOpen: boolean;
  readonly nodes: any[];
  readonly savedSecrets: K8sSecretItem[];
  readonly currentProfileName: string;
  readonly search: string;
  readonly selectedProfile: string | null;
  readonly activeItem: K8sSecretItem | null;
  readonly initialSecret?: K8sSecretItem | null;
  readonly secretId: string;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
}

export function useSecretModalData({
  isOpen,
  nodes,
  savedSecrets,
  currentProfileName,
  search,
  selectedProfile,
  activeItem,
  initialSecret,
  secretId,
  targetNodeId,
  targetNodeLabel,
}: UseSecretModalDataParams) {
  const [attachedComponents, setAttachedComponents] = useState<ComponentOption[]>([]);

  const allItems: OverviewItem[] = useMemo(
    () => extractAllOverviewItems(nodes, 'Secret', savedSecrets, currentProfileName),
    [nodes, savedSecrets, currentProfileName]
  );
  const filteredItems = useMemo(
    () => filterOverviewItems(allItems, search, 'Secret'),
    [allItems, search]
  );

  const profileItems = useMemo(() => {
    const targetProfile = selectedProfile || currentProfileName;
    return allItems.filter((item) => item.profileName === targetProfile);
  }, [allItems, selectedProfile, currentProfileName]);

  const availableComponents = useMemo(() => getAvailableWorkloadComponents(nodes), [nodes]);

  const existingSecrets = useMemo(
    () => extractUniqueRawItems<K8sSecretItem>(allItems, activeItem?.id || initialSecret?.id || secretId),
    [allItems, activeItem?.id, initialSecret?.id, secretId]
  );

  useEffect(() => {
    if (!isOpen) return;
    const initialSecId = initialSecret?.id;
    const initialSecName = initialSecret?.name;
    const resName = initialSecret?.resourceName;
    const currentNodes = useFlowStore.getState().nodes;
    const initialComps = findAllAttachedSecretComponents(
      initialSecId,
      initialSecName,
      currentNodes,
      resName
    );

    const resolved = appendTargetComponentOption(
      initialComps,
      targetNodeId,
      targetNodeLabel,
      currentNodes
    );
    setAttachedComponents(resolved);
  }, [isOpen, initialSecret?.id, targetNodeId]);

  return {
    attachedComponents,
    setAttachedComponents,
    allItems,
    filteredItems,
    profileItems,
    availableComponents,
    existingSecrets,
  };
}
