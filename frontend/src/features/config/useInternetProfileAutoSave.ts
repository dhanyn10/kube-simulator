import { useCallback, useEffect, useRef, useState } from 'react';
import type { InternetProfileItem } from '@/features/ui/kubechart';
import {
  buildInternetProfile,
  cleanupRenamedInternetProfile,
  saveInternetProfileSafely,
} from './internetProfilePersistence';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';
export type InternetProfileViewMode = 'grid' | 'details' | 'custom';

interface UseInternetProfileAutoSaveParams {
  readonly activeProfileName: string;
  readonly detailProfile: InternetProfileItem;
  readonly viewMode: InternetProfileViewMode;
  readonly isSimulating?: boolean;
  readonly detailNameConflict: boolean;
  readonly onDetailProfileNameSaved: (name: string) => void;
  readonly fetchProfiles: () => Promise<void>;
  readonly performUpdate: (updates: any) => void;
}

/**
 * Auto-save lifecycle for the Internet profile detail view: debounces edits,
 * persists through the backend gateway, and keeps the active profile in sync.
 */
export const useInternetProfileAutoSave = ({
  activeProfileName,
  detailProfile,
  viewMode,
  isSimulating = false,
  detailNameConflict,
  onDetailProfileNameSaved,
  fetchProfiles,
  performUpdate,
}: UseInternetProfileAutoSaveParams) => {
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('idle');
  const [isAutoSaveEnabled, setIsAutoSaveEnabled] = useState<boolean>(true);

  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const savedStatusTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstDetailRender = useRef<boolean>(true);
  const lastSavedDetailJsonRef = useRef<string>('');
  const persistedDetailNameRef = useRef<string>('');
  const latestDetailProfileRef = useRef<InternetProfileItem>(detailProfile);
  latestDetailProfileRef.current = detailProfile;
  const initialDetailProfileNameRef = useRef<string>('');
  const activeProfileNameRef = useRef(activeProfileName);
  activeProfileNameRef.current = activeProfileName;
  const fetchProfilesRef = useRef(fetchProfiles);
  fetchProfilesRef.current = fetchProfiles;
  const performUpdateRef = useRef(performUpdate);
  performUpdateRef.current = performUpdate;
  const isSimulatingRef = useRef(isSimulating);
  isSimulatingRef.current = isSimulating;
  const detailNameConflictRef = useRef(detailNameConflict);
  detailNameConflictRef.current = detailNameConflict;
  const onDetailProfileNameSavedRef = useRef(onDetailProfileNameSaved);
  onDetailProfileNameSavedRef.current = onDetailProfileNameSaved;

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
    persistedDetailNameRef.current = initialName;
    lastSavedDetailJsonRef.current = JSON.stringify(detailObj);
    isFirstDetailRender.current = true;
    setAutoSaveStatus('idle');
  }, []);

  const executeAutoSave = useCallback(async (currentDetail: InternetProfileItem) => {
    if (!currentDetail.name.trim()) return;
    // Never mutate the active profile while the simulation engine is ticking.
    // Pending edits are retried once the simulation is paused or stopped.
    if (isSimulatingRef.current) return;
    if (detailNameConflictRef.current) return;

    if (savedStatusTimerRef.current) {
      clearTimeout(savedStatusTimerRef.current);
      savedStatusTimerRef.current = null;
    }

    const currentActiveProfileName = activeProfileNameRef.current;
    setAutoSaveStatus('saving');

    const profileToSave = buildInternetProfile(currentDetail.name, currentDetail.hourly);
    const previousSavedName = persistedDetailNameRef.current;

    const saveSucceeded = await saveInternetProfileSafely(profileToSave);
    if (!saveSucceeded) {
      // Keep the profile dirty so a later save can retry the same edits.
      setAutoSaveStatus('error');
      return;
    }

    lastSavedDetailJsonRef.current = JSON.stringify(currentDetail);
    await cleanupRenamedInternetProfile(previousSavedName, profileToSave.name);
    persistedDetailNameRef.current = profileToSave.name;
    onDetailProfileNameSavedRef.current(profileToSave.name);

    await fetchProfilesRef.current();

    const isNodeActive = Boolean(
      currentActiveProfileName && (
        currentActiveProfileName === profileToSave.name ||
        currentActiveProfileName === initialDetailProfileNameRef.current
      )
    );

    if (isNodeActive) {
      initialDetailProfileNameRef.current = profileToSave.name;
      // Editing a profile updates its definition only. It must not re-apply the
      // profile or reset traffic, otherwise the running profile clock jumps back.
      performUpdateRef.current({
        connectionProfile: profileToSave,
        activeProfileName: profileToSave.name
      });
    }

    setAutoSaveStatus('saved');
    if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
    savedStatusTimerRef.current = setTimeout(() => {
      setAutoSaveStatus('idle');
    }, 2000);
  }, []);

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

      if (!isAutoSaveEnabled || isSimulating) return;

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
  }, [detailProfile, viewMode, isAutoSaveEnabled, isSimulating, executeAutoSave]);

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
