import { useCallback, useEffect, useRef, useState } from 'react';
import type { InternetProfileItem } from '@/features/ui/kubechart';
import { buildInternetProfile, saveInternetProfileSafely } from './internetProfilePersistence';

type AutoSaveStatus = 'idle' | 'saving' | 'saved';
export type InternetProfileViewMode = 'grid' | 'details' | 'custom';

interface UseInternetProfileAutoSaveParams {
  readonly activeProfileName: string;
  readonly detailProfile: InternetProfileItem;
  readonly viewMode: InternetProfileViewMode;
  readonly fetchProfiles: () => Promise<void>;
  readonly performUpdate: (updates: any) => void;
  readonly selectedNode: any;
}

/**
 * Auto-save lifecycle for the Internet profile detail view: debounces edits,
 * persists through the backend gateway, and keeps the active profile in sync.
 */
export const useInternetProfileAutoSave = ({
  activeProfileName,
  detailProfile,
  viewMode,
  fetchProfiles,
  performUpdate,
  selectedNode,
}: UseInternetProfileAutoSaveParams) => {
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('idle');
  const [isAutoSaveEnabled, setIsAutoSaveEnabled] = useState<boolean>(true);

  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const savedStatusTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstDetailRender = useRef<boolean>(true);
  const lastSavedDetailJsonRef = useRef<string>('');
  const latestDetailProfileRef = useRef<InternetProfileItem>(detailProfile);
  latestDetailProfileRef.current = detailProfile;
  const initialDetailProfileNameRef = useRef<string>('');

  const cancelPendingAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  const clearAutoSaveTimers = useCallback(() => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
    setAutoSaveStatus('idle');
  }, []);

  const prepareDetailTracking = useCallback((detailObj: InternetProfileItem, initialName: string) => {
    initialDetailProfileNameRef.current = initialName;
    lastSavedDetailJsonRef.current = JSON.stringify(detailObj);
    isFirstDetailRender.current = true;
    setAutoSaveStatus('idle');
  }, []);

  const executeAutoSave = useCallback(async (currentDetail: InternetProfileItem) => {
    if (!currentDetail.name.trim()) return;

    setAutoSaveStatus('saving');

    const profileToSave = buildInternetProfile(currentDetail.name, currentDetail.hourly);

    lastSavedDetailJsonRef.current = JSON.stringify(currentDetail);

    await saveInternetProfileSafely(profileToSave);

    await fetchProfiles();

    const isNodeActive = Boolean(
      activeProfileName && (
        activeProfileName === profileToSave.name ||
        activeProfileName === initialDetailProfileNameRef.current
      )
    );

    if (isNodeActive) {
      initialDetailProfileNameRef.current = profileToSave.name;
      // Editing a profile updates its definition only. It must not re-apply the
      // profile or reset traffic, otherwise the running profile clock jumps back.
      performUpdate({
        connectionProfile: profileToSave,
        activeProfileName: profileToSave.name
      });
    }

    setAutoSaveStatus('saved');
    if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
    savedStatusTimerRef.current = setTimeout(() => {
      setAutoSaveStatus('idle');
    }, 2000);
  }, [fetchProfiles, activeProfileName, selectedNode, performUpdate]);

  const handleManualAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    void executeAutoSave(detailProfile);
  }, [executeAutoSave, detailProfile]);

  useEffect(() => {
    if (viewMode === 'details') {
      if (isFirstDetailRender.current) {
        isFirstDetailRender.current = false;
        return;
      }

      if (!isAutoSaveEnabled) return;

      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }

      autoSaveTimerRef.current = setTimeout(() => {
        autoSaveTimerRef.current = null;
        const latestDetail = latestDetailProfileRef.current;
        if (JSON.stringify(latestDetail) === lastSavedDetailJsonRef.current) {
          return;
        }
        void executeAutoSave(latestDetail);
      }, 3000);
    } else {
      isFirstDetailRender.current = true;
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    }

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [detailProfile, viewMode, isAutoSaveEnabled, executeAutoSave]);

  return {
    autoSaveStatus,
    setAutoSaveStatus,
    isAutoSaveEnabled,
    setIsAutoSaveEnabled,
    handleManualAutoSave,
    cancelPendingAutoSave,
    clearAutoSaveTimers,
    prepareDetailTracking,
  };
};
