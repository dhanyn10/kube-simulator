import { useState, useEffect, useCallback, useRef } from 'react';
import { useFlowStore } from '@/store';
import { getBackendGateway } from '@/gateway';
import type { InternetProfileItem } from '@/features/ui/kubechart';
import {
  ECOMMERCE_PROFILE,
  generateRandomHourlyValues,
} from './internetProfileGenerators';
import { normalizeInternetProfile } from './internetProfilePersistence';
import { useInternetProfileAutoSave } from './useInternetProfileAutoSave';
import { useInternetProfileActions } from './useInternetProfileActions';

export type { InternetProfileItem };
export {
  ECOMMERCE_PROFILE,
  generateCustomProfileKey,
  generateRandomHourlyValues,
} from './internetProfileGenerators';

/**
 * Custom hook providing business logic for Internet Connection Profile Simulation Modal.
 */
export const useInternetProfileModal = (
  isOpen: boolean,
  selectedNode: any,
  performUpdate: (updates: any) => void,
  _onClose: () => void
) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const [profiles, setProfiles] = useState<InternetProfileItem[]>([ECOMMERCE_PROFILE]);

  // The Internet node data is the single source of truth for the applied profile.
  // selectedNode is derived from the store's nodes array, so it updates as soon as
  // performUpdate writes to the node. No mirrored local state to drift out of sync.
  const nodeData = selectedNode?.data || {};
  const activeProfileName = String(nodeData.activeProfileName || '');
  const [viewMode, setViewMode] = useState<'grid' | 'details' | 'custom'>('grid');
  const [detailProfile, setDetailProfile] = useState<InternetProfileItem>(ECOMMERCE_PROFILE);
  const [detailSourceProfileName, setDetailSourceProfileName] = useState<string>('');
  const [isModifiedCustom, setIsModifiedCustom] = useState<boolean>(false);
  const [newProfileName, setNewProfileName] = useState<string>('');
  const [customHourlyValues, setCustomHourlyValues] = useState<Record<string, number>>(() =>
    generateRandomHourlyValues()
  );

  const prevIsOpenRef = useRef<boolean>(false);

  const fetchProfiles = useCallback(async () => {
    try {
      const savedProfiles = await getBackendGateway().getInternetProfiles();
      if (Array.isArray(savedProfiles) && savedProfiles.length > 0) {
        const normalizedSaved = savedProfiles.map((p) => normalizeInternetProfile(p));
        const merged = [
          ECOMMERCE_PROFILE,
          ...normalizedSaved.filter((p) => p.name !== ECOMMERCE_PROFILE.name)
        ];
        setProfiles(merged);
      } else {
        setProfiles([ECOMMERCE_PROFILE]);
      }
    } catch {
      setProfiles([ECOMMERCE_PROFILE]);
    }
  }, []);

  const isSimulating = useFlowStore((state) => state.isSimulating);

  const trimmedDetailName = detailProfile.name.trim();
  const detailNameConflict = Boolean(
    detailSourceProfileName &&
      trimmedDetailName &&
      trimmedDetailName !== detailSourceProfileName &&
      profiles.some((profile) => profile.name === trimmedDetailName)
  );
  const detailNameError = detailNameConflict
    ? `A profile named "${trimmedDetailName}" already exists.`
    : '';
  const trimmedNewProfileName = newProfileName.trim();
  const customNameConflict = Boolean(
    trimmedNewProfileName && profiles.some((profile) => profile.name === trimmedNewProfileName)
  );
  const customNameError = customNameConflict
    ? `A profile named "${trimmedNewProfileName}" already exists.`
    : '';

  const {
    autoSaveStatus,
    setAutoSaveStatus,
    isAutoSaveEnabled,
    setIsAutoSaveEnabled,
    handleManualAutoSave,
    cancelPendingAutoSave,
    clearAutoSaveTimers,
    prepareDetailTracking,
  } = useInternetProfileAutoSave({
    activeProfileName,
    detailProfile,
    viewMode,
    isSimulating,
    detailNameConflict,
    onDetailProfileNameSaved: setDetailSourceProfileName,
    fetchProfiles,
    performUpdate,
  });

  useEffect(() => {
    if (isOpen) {
      void fetchProfiles();
      if (!prevIsOpenRef.current) {
        setViewMode('grid');
        setIsModifiedCustom(false);
        setAutoSaveStatus('idle');
      }
    } else {
      clearAutoSaveTimers();
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, fetchProfiles, clearAutoSaveTimers, setAutoSaveStatus]);

  const {
    handleStartCustomProfile,
    handleRandomizeCustomValues,
    handleUpdateCustomPoint,
    handleApplyProfile,
    handleOpenDetails,
    handleUpdateDetailPoint,
    handleSetDetailProfileObj,
    handleUpdateDetailName,
    handleSaveAndApplyDetailProfile,
    handleSaveCustomProfile,
    handleDeleteProfile,
  } = useInternetProfileActions({
    profiles,
    activeProfileName,
    detailSourceProfileName,
    detailNameConflict,
    customNameConflict,
    nodeData,
    isSimulating,
    fetchProfiles,
    performUpdate,
    detailProfile,
    setDetailProfile,
    setDetailSourceProfileName,
    setViewMode,
    newProfileName,
    setNewProfileName,
    customHourlyValues,
    setCustomHourlyValues,
    isModifiedCustom,
    setIsModifiedCustom,
    prepareDetailTracking,
    cancelPendingAutoSave,
  });

  const activeProfile = profiles.find((p) => p.name === activeProfileName) || null;
  const isDetailApplied = Boolean(
    activeProfileName && (
      detailProfile.name === activeProfileName ||
      detailSourceProfileName === activeProfileName
    )
  );

  return {
    colorMode,
    profiles,
    activeProfileName,
    activeProfile,
    viewMode,
    setViewMode,
    detailProfile,
    isDetailApplied,
    detailNameError,
    customNameError,
    isModifiedCustom,
    newProfileName,
    setNewProfileName,
    customHourlyValues,
    setCustomHourlyValues,
    handleStartCustomProfile,
    handleRandomizeCustomValues,
    handleUpdateCustomPoint,
    handleApplyProfile,
    handleOpenDetails,
    handleUpdateDetailPoint,
    handleSetDetailProfileObj,
    handleUpdateDetailName,
    handleSaveAndApplyDetailProfile,
    handleSaveCustomProfile,
    handleDeleteProfile,
    autoSaveStatus,
    isAutoSaveEnabled,
    setIsAutoSaveEnabled,
    handleManualAutoSave
  };
};
