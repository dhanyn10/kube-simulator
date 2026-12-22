export type SecretModalViewMode = 'form' | 'list' | 'profile';

export {
  resolveTargetOptionLabel,
  getAvailableWorkloadComponents,
  appendTargetComponentOption,
} from '@/features/workload/podReplicaGroupHelpers';
export { extractUniqueRawItems } from './configMapModalHelpers';
export {
  type SecretLogLevel,
  buildSecretItem,
  findAllAttachedSecretComponents,
  syncNodesSecret,
  mergeAttachedSecretComponents,
  removeSecretFromNodeOrStore,
  type DetachSecretParams,
  detachSecretComponent,
  type AttachSecretParams,
  attachSecretComponent,
} from './secretAttachmentHelpers';

/**
 * Chooses the modal title for the current Secret view mode.
 *
 * @param mode - Active view mode (`form`, `list`, or `profile`).
 * @param hasExistingItem - Whether a Secret is being edited rather than newly attached.
 * @param selectedProfile - Optional canvas profile name shown in profile mode.
 * @returns A localized title appropriate for the mode and edit state.
 */
export function getSecretModalTitle(
  mode: SecretModalViewMode,
  hasExistingItem: boolean,
  selectedProfile?: string | null
): string {
  if (mode === 'list') {
    return 'Cluster Secrets Overview';
  }
  if (mode === 'profile') {
    return `Secret Profile — ${selectedProfile || 'Canvas Profile'}`;
  }
  return hasExistingItem ? 'Edit Secret' : 'Attach Secret';
}

/**
 * Builds the modal subtitle that summarizes list counts, profile context, or the
 * form target card based on the current view mode.
 *
 * @param mode - Active view mode (`form`, `list`, or `profile`).
 * @param filteredCount - Number of Secrets visible after filtering (list mode).
 * @param targetNodeLabel - Optional label of the target card shown in form mode.
 * @param selectedProfile - Optional canvas profile name shown in profile mode.
 * @returns A subtitle string tailored to the active mode.
 */
export function getSecretModalSubtitle(
  mode: SecretModalViewMode,
  filteredCount: number,
  targetNodeLabel?: string,
  selectedProfile?: string | null
): string {
  if (mode === 'list') {
    const suffix = filteredCount === 1 ? '' : 's';
    return `${filteredCount} Secret${suffix} available across cluster`;
  }
  if (mode === 'profile') {
    return `Canvas Profile: ${selectedProfile || 'Active'} • Evaluation Precedence Order`;
  }
  if (targetNodeLabel) {
    return `Target card: ${targetNodeLabel}`;
  }
  return 'Configure Sensitive Key-Value Data';
}
