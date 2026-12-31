import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WailsBackendGateway } from '@/gateway/WailsBackendGateway';

describe('WailsBackendGateway profile and logging operations', () => {
  beforeEach(() => {
    delete (globalThis as any).go;
  });

  afterEach(() => {
    delete (globalThis as any).go;
  });

  it('delegates traffic weight and combined profile operations with safe fallbacks', async () => {
    const gw = new WailsBackendGateway();

    await expect(gw.saveTrafficWeightProfile('Mix', '{}')).resolves.toBe(true);
    await expect(gw.deleteTrafficWeightProfile('Mix')).resolves.toBe(true);
    await expect(gw.saveCombinedProfile('Combined', '{}')).resolves.toBe(true);
    await expect(gw.deleteCombinedProfile('Combined')).resolves.toBe(true);
  });

  it('delegates log storage and retention operations with safe fallbacks', async () => {
    const gw = new WailsBackendGateway();

    await expect(gw.getLogStorageInfo()).resolves.toEqual({
      retainedBytes: 0,
      maxTotalBytes: 0,
      ceilingBytes: 0,
      retentionDays: 0,
      logDirectory: '',
    });
    await expect(gw.setLogRetentionDays(14)).resolves.toBe(true);
    await expect(gw.setLogMaxTotalBytes(1024)).resolves.toBe(true);
    await expect(gw.purgeAllLogs()).resolves.toBe(0);
  });
});
