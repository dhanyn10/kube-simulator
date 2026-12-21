import { useState, useEffect, useCallback, useRef } from 'react';
import { useFlowStore } from '@/store';
import { logger } from '@/features/logging/logger';
import { fetchAboutData, formatAboutCopyText, SystemInfo, UpdateInfo } from './aboutDialogHelpers';

export interface UseAboutDialogProps {
  isOpen: boolean;
}

/**
 * Hook that loads and manages the data shown in the About dialog: app version,
 * system information, update availability, and clipboard copy state.
 *
 * @param props - Hook configuration.
 * @param props.isOpen - Whether the dialog is open; when true the data is (re)fetched.
 * @returns An object exposing the resolved version, system/update info, loading and
 * copy flags, `handleCopy` for copying the about text, `handleRetry` to refetch, plus
 * the active color mode, app name, and copyright text.
 * @remarks Triggers a fetch each time the dialog opens, supports simulated update
 * overrides from the flow store, and clears the "copied" flag 2 seconds after a copy.
 */
export const useAboutDialog = ({ isOpen }: UseAboutDialogProps) => {
  const colorMode = useFlowStore((state: any) => state.colorMode);
  const simulatedUpdateInfo = useFlowStore((state: any) => state.simulatedUpdateInfo);
  const simulatedCurrentVersion = useFlowStore((state: any) => state.simulatedCurrentVersion);

  const [appVersion, setAppVersion] = useState('');
  const [appName] = useState('Kube Simulator');
  const [appCopyright] = useState('Copyright 2026');
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [copied, setCopied] = useState(false);

  const appVersionRef = useRef(appVersion);
  appVersionRef.current = appVersion;

  const loadData = useCallback(() => {
    setIsCheckingUpdate(true);
    fetchAboutData(
      appVersionRef.current,
      setSystemInfo,
      (v) => setAppVersion(simulatedCurrentVersion || v),
      setUpdateInfo,
      simulatedUpdateInfo
    )
      .catch((error) => logger.error('Failed to fetch info:', error))
      .finally(() => setIsCheckingUpdate(false));
  }, [simulatedUpdateInfo, simulatedCurrentVersion]);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, loadData]);

  const displayVersion = simulatedCurrentVersion || appVersion;

  const handleCopy = async () => {
    const textToCopy = formatAboutCopyText(appName, displayVersion, systemInfo, appCopyright);
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      logger.error('Failed to copy', err);
    }
  };

  return {
    colorMode,
    appName,
    appCopyright,
    displayVersion,
    systemInfo,
    updateInfo,
    isCheckingUpdate,
    copied,
    handleCopy,
    handleRetry: loadData,
  };
};
