/**
 * Hook for BaseNode status, container styles, properties computation,
 * stacked pod label masking (`basename-podHash-*****`), and replica segment hover indexing.
 */

import { useFlowStore } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { useNodeStyles } from '@/hooks/useNodeStyles';
import { useNodeRename } from '@/hooks/useNodeEditor';
import { useNodeStatus, useNodeContainerStyles, getNodeBorderColorHex } from '@/hooks/useNodeStatusStyles';
import { K8sNodeData } from '@/types';
import { getPodReplicaInfo } from '@/features/canvas/podReplicaHelpers';
import {
  evaluateAutocompleteHover,
  formatDisplayLabel,
} from './baseNodeHelpers';
import { extractPodBaseName } from '@/domain/k8s/podReplicaGroupHelpers';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';
import { isAttachSidebarItem } from './attachDragHelpers';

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
  statusOverride,
  nodeType,
  variant = 'default',
}: {
  id: string;
  data: K8sNodeData;
  selected?: boolean;
  color: string;
  statusOverride?: 'pending' | 'ready' | 'crashing';
  nodeType?: string;
  variant?: 'default' | 'workload';
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const draggingSidebarItem = useFlowStore((state) => state.draggingSidebarItem);
  const hoveredAutocompletePodName = useFlowStore((state) => state.hoveredAutocompletePodName);

  const podBaseName = extractPodBaseName(data);
  const { isAutocompleteHovered, hoveredPodIndex } = evaluateAutocompleteHover(id, data, hoveredAutocompletePodName);

  const { transitionClasses } = useNodeStyles(id);

  const isRoleDragging = isAttachSidebarItem(draggingSidebarItem);
  const effectiveNodeType = data.type || nodeType;

  const { parentId, isInsideNamespace } = useFlowStore(
    useShallow((state) => {
      const nodeIndex = getNodeGraphIndex(state.nodes);
      const currentNode = nodeIndex.getById(id);
      const currentParentId = currentNode?.parentId;
      const parentNode = currentParentId ? nodeIndex.getById(currentParentId) : undefined;
      const grandParentNode = parentNode?.parentId ? nodeIndex.getById(parentNode.parentId) : undefined;
      return {
        parentId: currentParentId || undefined,
        isInsideNamespace: Boolean(
          currentParentId && (parentNode?.type === 'Namespace' || grandParentNode?.type === 'Namespace')
        ),
      };
    })
  );

  const renameSeed = data.label || data.baseName ? podBaseName : id;
  const { isEditing, setIsEditing, editValue, setEditValue, inputRef, handleRename, onKeyDown, isDuplicate, errorMessage } =
    useNodeRename(renameSeed, data.onRename, {
      nodeId: id,
      type: effectiveNodeType,
      parentId: parentId || data.parentId,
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
      nodeType: effectiveNodeType,
      isInsideNamespace,
      isHovered: data.isHovered,
      isDetaching: data.isDetaching,
      dropFeedback: data.dropFeedback,
      isAutocompleteHovered,
      borderColorHex,
      variant,
    });

  const {
    replicas,
    parentReplicas,
    isStackedPod,
    isStackedCard,
    isMegaPod,
    showDashedProgress,
  } = getPodReplicaInfo(data);
  const displayLabel = formatDisplayLabel(data, podBaseName, isStackedPod) || id;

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
