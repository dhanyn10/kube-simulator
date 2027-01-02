import { K8sNodeData } from '@/types';

/** Key/value entry rendered by the Secret card and editors. */
export type SecretNodeEntry = { key: string; value: string };

/** Editable Secret entry, optionally carrying a stable row id for React keys. */
export type SecretNodeFormEntry = SecretNodeEntry & { id?: string };

/**
 * Returns the entries a standalone Secret node should display/export.
 *
 * Secret nodes store their own `secretData`; projects saved before that field
 * existed kept the entries in `configData`, so that remains the fallback.
 */
export const getSecretNodeItems = (data: Partial<K8sNodeData> | undefined): SecretNodeEntry[] => {
  if (!data) return [];
  if (Array.isArray(data.secretData) && data.secretData.length > 0) {
    return data.secretData as SecretNodeEntry[];
  }
  return Array.isArray(data.configData) ? data.configData : [];
};

/**
 * Builds the canonical patch when the config panel edits a standalone Secret.
 * Writes `secretData` and clears the legacy `configData` fallback so manifest,
 * card, and env export all read the same entries.
 */
export const getSecretNodeWritePatch = (
  entries: SecretNodeFormEntry[]
): { secretData: SecretNodeFormEntry[]; configData: undefined } => ({
  secretData: entries,
  configData: undefined,
});
