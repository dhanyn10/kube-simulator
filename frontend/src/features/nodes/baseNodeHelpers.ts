/**
 * Pure helpers for BaseNode label formatting and autocomplete hover targeting.
 */

import { K8sNodeData } from '@/types';

/**
 * Extracts base application name for Pod resource cards.
 *
 * @param data - Kubernetes node data object.
 * @returns Clean base name string for editing and display.
 */
export const extractPodBaseName = (data: K8sNodeData): string => {
  if (data.type && data.type !== 'Pod') return data.baseName || data.label || 'pod';
  if (data.baseName) return data.baseName;

  const hash = data.podHash;
  const suf = data.replicaSuffix;
  const label = data.label;

  if (hash && suf && label?.endsWith(`-${hash}-${suf}`)) {
    return label.slice(0, -(hash.length + suf.length + 2));
  }
  if (hash && label?.endsWith(`-${hash}`)) {
    return label.slice(0, -(hash.length + 1));
  }
  if (suf && label?.endsWith(`-${suf}`)) {
    return label.slice(0, -(suf.length + 1));
  }
  return data.label || 'pod';
};

/**
 * Evaluates whether a canvas node is targeted by terminal autocomplete hover,
 * and determines the exact pod replica index targeted for segment highlighting.
 *
 * @param id - Canvas node ID.
 * @param data - Kubernetes node data object.
 * @param hoveredName - Currently hovered autocomplete pod name string from store.
 * @returns Object containing boolean hover flag and target pod index.
 */
export const evaluateAutocompleteHover = (
  id: string,
  data: K8sNodeData,
  hoveredName: string | null
): { isAutocompleteHovered: boolean; hoveredPodIndex: number | null } => {
  if (!hoveredName) {
    return { isAutocompleteHovered: false, hoveredPodIndex: null };
  }

  if (data.label === hoveredName || id === hoveredName) {
    return { isAutocompleteHovered: true, hoveredPodIndex: 0 };
  }

  const isStatefulSet = data.workloadType === 'StatefulSet' || data.type === 'StatefulSet';

  if (data.type === 'Pod' && (data.podHash || isStatefulSet)) {
    if (Array.isArray(data.replicaSuffixes) && data.replicaSuffixes.length > 0) {
      const idx = data.replicaSuffixes.findIndex((suf: string) =>
        hoveredName === `${data.baseName || 'pod'}-${suf}` ||
        hoveredName.endsWith(`-${suf}`) ||
        (data.podHash && hoveredName.includes(`-${data.podHash}-${suf}`))
      );
      if (idx !== -1) {
        return { isAutocompleteHovered: true, hoveredPodIndex: idx };
      }
    } else if (
      data.replicaSuffix &&
      (hoveredName.endsWith(`-${data.replicaSuffix}`) ||
       (data.podHash && hoveredName.includes(`-${data.podHash}-${data.replicaSuffix}`)))
    ) {
      return { isAutocompleteHovered: true, hoveredPodIndex: 0 };
    }
  }

  return { isAutocompleteHovered: false, hoveredPodIndex: null };
};

/**
 * Formats display label for canvas card rendering, masking stacked pod replicas as `basename-podHash-*****`.
 *
 * @param data - Kubernetes node data object.
 * @param podBaseName - Extracted base pod name string.
 * @param isStackedPod - Flag indicating if pod card represents stacked replicas (> 3).
 * @returns Formatted label string for card header rendering.
 */
export const formatDisplayLabel = (data: K8sNodeData, podBaseName: string, isStackedPod: boolean): string => {
  if (!isStackedPod) return data.label;
  if (data.workloadType === 'StatefulSet' || data.type === 'StatefulSet') {
    return `${podBaseName}-*`;
  }
  return data.podHash ? `${podBaseName}-${data.podHash}-*****` : `${podBaseName}-*****`;
};
