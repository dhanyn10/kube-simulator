/**
 * Hook for BaseNode status, container styles, properties computation,
 * stacked pod label masking (`basename-podHash-*****`), and replica segment hover indexing.
 */

import { useFlowStore } from '@/store';
import { useNodeStyles } from '@/hooks/useNodeStyles';
import { useNodeRename } from '@/hooks/useNodeEditor';
import { useNodeStatus, useNodeContainerStyles, getNodeBorderColorHex } from '@/hooks/useNodeStatusStyles';
import { K8sNodeData } from '@/types';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import { findNodeById } from '@/features/nodes/nodeLookup';
import {
  evaluateAutocompleteHover,
  formatDisplayLabel,
} from './baseNodeHelpers';
import { extractPodBaseName } from '@/features/workload/podReplicaGroupHelpers';

/**
 * Custom hook encapsulating business logic, status styles, display label formatting,
 * and autocomplete hover targeting for BaseNode canvas cards.
 *
 * @param params - Object containing node ID, data, selection state, color theme, and optional status override.
 * @returns Evaluated node styles, edit state, replica count, display label, and hovered pod index.
 */
export const useBaseNodeHandler = ({
  id,
  data,
  selected,
  color,
  statusOverride
}: {
  id: string;
  data: K8sNodeData;
  selected?: boolean;
  color: string;
  statusOverride?: 'pending' | 'ready' | 'crashing';
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const draggingSidebarItem = useFlowStore((state) => state.draggingSidebarItem);
  const hoveredAutocompletePodName = useFlowStore((state) => state.hoveredAutocompletePodName);

  const podBaseName = extractPodBaseName(data);
  const { isAutocompleteHovered, hoveredPodIndex } = evaluateAutocompleteHover(id, data, hoveredAutocompletePodName);

  const { transitionClasses } = useNodeStyles(id);

  const isRoleDragging = draggingSidebarItem === 'Role' || draggingSidebarItem === 'ConfigMap' || draggingSidebarItem === 'HPA' || draggingSidebarItem === 'VPA';

  const currentNode = useFlowStore((state) => findNodeById(state.nodes, id));
  const parentNode = useFlowStore((state) => {
    const parentId = currentNode?.parentId;
    return parentId ? findNodeById(state.nodes, parentId) : undefined;
  });
  const grandParentNode = useFlowStore((state) => {
    const grandParentId = parentNode?.parentId;
    return grandParentId ? findNodeById(state.nodes, grandParentId) : undefined;
  });
  const isInsideNamespace = currentNode?.parentId
    ? (parentNode?.type === 'Namespace' || grandParentNode?.type === 'Namespace')
    : false;

  const { isEditing, setIsEditing, editValue, setEditValue, inputRef, handleRename, onKeyDown, isDuplicate, errorMessage } =
    useNodeRename(podBaseName, data.onRename, {
      nodeId: id,
      type: data.type,
      parentId: currentNode?.parentId || data.parentId,
    });

  const { isPending, isReady, isCrashing, statusIconColor, statusTextColor, statusDotColor } =
    useNodeStatus(data, statusOverride, color, colorMode);

  const borderColorHex = getNodeBorderColorHex(isPending, isReady, isCrashing, color);

  const { containerClasses, progressEmptyBgClass } =
    useNodeContainerStyles({
      selected,
      isReady,
      isPending,
      isCrashing,
      color,
      colorMode,
      isRoleDragging,
      nodeType: data.type,
      isInsideNamespace,
      isHovered: data.isHovered,
      isAutocompleteHovered,
      borderColorHex
    });

  const {
    replicas,
    parentReplicas,
    isStackedPod,
    isStackedCard,
    isMegaPod,
    showDashedProgress,
  } = getPodReplicaInfo(data);
  const displayLabel = formatDisplayLabel(data, podBaseName, isStackedPod);

  return {
    colorMode,
    transitionClasses,
    isEditing,
    setIsEditing,
    editValue,
    setEditValue,
    inputRef,
    handleRename,
    onKeyDown,
    isDuplicate,
    errorMessage,
    isPending,
    isReady,
    isCrashing,
    statusIconColor,
    statusTextColor,
    statusDotColor,
    containerClasses,
    progressEmptyBgClass,
    replicas,
    parentReplicas,
    isMegaPod,
    showDashedProgress,
    isStackedPod,
    isStackedCard,
    isAutocompleteHovered,
    hoveredPodIndex,
    borderColorHex,
    displayLabel,
  };
};
