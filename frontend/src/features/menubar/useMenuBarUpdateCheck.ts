import { useState, useEffect, useMemo } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';

type FlowState = ReturnType<typeof useFlowStore.getState>;

/**
 * Background update check on mount and effective update info derived from the
 * store's simulated update state.
 */
export const useMenuBarUpdateCheck = () => {
  const simulatedUpdateInfo = useFlowStore((state: FlowState) => state.simulatedUpdateInfo);
  const [updateAvailableInfo, setUpdateAvailableInfo] = useState<{ version: string; releaseUrl: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    const checkForUpdatesBg = async () => {
      try {
        const rawApp = (globalThis as any).go?.main?.App;
        const gateway = getBackendGateway();

        let sysInfo: any = null;
        if (rawApp?.GetSystemInfo) {
          sysInfo = await rawApp.GetSystemInfo();
        } else {
          sysInfo = await gateway.getSystemInfo();
        }

        const currentVer = sysInfo?.version || '';

        let update: any = null;
        if (rawApp?.CheckForUpdates) {
          update = await rawApp.CheckForUpdates(currentVer);
        } else {
          update = await gateway.checkForUpdates(currentVer);
        }

        if (isMounted && update?.updateAvailable && update?.latestVersion) {
          setUpdateAvailableInfo({
            version: update.latestVersion,
            releaseUrl: update.releaseUrl || 'https://github.com/dhanyn10/kube-simulator/releases',
          });
        }
      } catch {
        // Ignore background network check errors
      }
    };

    void checkForUpdatesBg();
    return () => { isMounted = false; };
  }, []);

  const effectiveUpdateInfo = useMemo(() => {
    if (simulatedUpdateInfo) {
      return { version: simulatedUpdateInfo.latestVersion, releaseUrl: simulatedUpdateInfo.releaseUrl };
    }
    return updateAvailableInfo;
  }, [simulatedUpdateInfo, updateAvailableInfo]);

  return { effectiveUpdateInfo };
};
