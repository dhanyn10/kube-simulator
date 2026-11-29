import { getBackendGateway } from '@/gateway';

export const saveSettingIfAvailable = (key: string, value: string): void => {
  const gw = getBackendGateway();
  void gw.saveSetting(key, value);
};
