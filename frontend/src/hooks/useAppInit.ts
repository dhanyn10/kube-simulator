import { useEffect } from 'react';
import { getBackendGateway } from '@/gateway';
import { useFlowStore } from '@/store';
import { logger } from '@/features/logging/logger';
import { loadVpaHistory } from '@/features/workload/vpaHistoryStorage';

/** Initializes app-wide state and side effects on mount. */
export function useAppInit(
  isDetachedMode: boolean,
  loadSettingsJson: () => void,
  setGlobalEdgeColors: any,
  setSystemResources: any,
  setIsAboutDialogOpen: (open: boolean) => void
) {
  useEffect(() => {
    if (isDetachedMode) return;
    loadSettingsJson();
    void loadVpaHistory();

    const gw = getBackendGateway();

    gw.getSystemInfo()
      .then((info: any) => {
        if (info?.version) {
          useFlowStore.getState().setAppVersion(info.version);
        }
      })
      .catch(() => {});

    void Promise.all([
      gw.getSetting('globalEdgeColor'),
      gw.getSetting('globalEdgeErrorColor'),
    ]).then(([color, errorColor]: [string, string]) => {
      if (color !== '' || errorColor !== '') {
        setGlobalEdgeColors(
          color || 'var(--color-mat-indigo)',
          errorColor || 'var(--color-mat-red)'
        );
      }
    }).catch(() => {});

    const fetchResources = () => {
      gw.getSystemResources()
        .then((resources: any) => {
          if (resources) setSystemResources(resources);
        })
        .catch((err) => {
          if (!String(err).includes('not registered')) {
            logger.error('[App] Failed to fetch system resources:', err);
          }
        });
    };

    fetchResources();
    const interval = setInterval(fetchResources, 1000);
    return () => clearInterval(interval);
  }, [isDetachedMode, loadSettingsJson, setGlobalEdgeColors, setSystemResources]);

  useEffect(() => {
    const unsubscribe = getBackendGateway().onEvent('openAboutDialog', () => {
      setIsAboutDialogOpen(true);
    });
    return () => {
      unsubscribe();
    };
  }, [setIsAboutDialogOpen]);
}
