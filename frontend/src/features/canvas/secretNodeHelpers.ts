import { K8sNodeData } from '@/types';

/** Key/value entry rendered by the Secret card. */
export type SecretNodeEntry = { key: string; value: string };

/**
 * Returns the entries a Secret node should display.
 *
 * Secret nodes store their own `secretData`; projects saved before that field
 * existed kept the entries in `configData`, so that remains the fallback.
 *
 * @param data Secret node data (may be partial while a node is being built).
 * @returns The node's secret entries, or an empty array when it has none.
 */
export const getSecretNodeItems = (data: Partial<K8sNodeData> | undefined): SecretNodeEntry[] => {
  if (!data) return [];
  if (Array.isArray(data.secretData) && data.secretData.length > 0) {
    return data.secretData as SecretNodeEntry[];
  }
  return Array.isArray(data.configData) ? data.configData : [];
};
