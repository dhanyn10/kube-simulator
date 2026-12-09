/** Shared persistence helpers used by the composed UI slices. */

import { getBackendGateway } from '@/gateway';

/** Persists a setting through the backend gateway when one is available. */
export const saveSettingIfAvailable = (key: string, value: string): void => {
  const gw = getBackendGateway();
  void gw.saveSetting(key, value);
};
