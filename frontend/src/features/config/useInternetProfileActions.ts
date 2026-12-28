import type { Dispatch, SetStateAction } from 'react';
import type { InternetProfileItem } from '@/features/ui/kubechart';
import {
  ECOMMERCE_PROFILE,
  generateCustomProfileKey,
  generateRandomHourlyValues,
} from './internetProfileGenerators';
import {
  buildInternetProfile,
  cleanupRenamedInternetProfile,
  deleteInternetProfileSafely,
  saveInternetProfileSafely,
} from './internetProfilePersistence';
import type { AutoSaveStatus, InternetProfileViewMode } from './useInternetProfileAutoSave';

interface UseInternetProfileActionsParams {
  readonly profiles: InternetProfileItem[];
  readonly activeProfileName: string;
  readonly detailSourceProfileName: string;
  readonly detailNameConflict: boolean;
  readonly customNameConflict: boolean;
  readonly nodeData: any;
  readonly isSimulating: boolean;
  readonly fetchProfiles: () => Promise<void>;
  readonly performUpdate: (updates: any) => void;
  readonly detailProfile: InternetProfileItem;
  readonly setDetailProfile: Dispatch<SetStateAction<InternetProfileItem>>;
  readonly setDetailSourceProfileName: Dispatch<SetStateAction<string>>;
  readonly setViewMode: Dispatch<SetStateAction<InternetProfileViewMode>>;
  readonly newProfileName: string;
  readonly setNewProfileName: Dispatch<SetStateAction<string>>;
  readonly customHourlyValues: Record<string, number>;
  readonly setCustomHourlyValues: Dispatch<SetStateAction<Record<string, number>>>;
  readonly prepareDetailTracking: (detailObj: InternetProfileItem, initialName: string) => void;
  readonly cancelPendingAutoSave: () => void;
  readonly setAutoSaveStatus: Dispatch<SetStateAction<AutoSaveStatus>>;
  readonly setActionError: Dispatch<SetStateAction<string>>;
}

/**
 * User actions for the Internet profile modal: applying, opening, editing,
 * saving, creating, and deleting profiles.
 */
export const useInternetProfileActions = ({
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
  prepareDetailTracking,
  cancelPendingAutoSave,
  setAutoSaveStatus,
  setActionError,
}: UseInternetProfileActionsParams) => {
  const handleStartCustomProfile = () => {
    if (isSimulating) return;
    setActionError('');
    setNewProfileName(generateCustomProfileKey());
    setCustomHourlyValues(generateRandomHourlyValues());
    setViewMode('custom');
  };

  const handleRandomizeCustomValues = () => {
    if (isSimulating) return;
    setCustomHourlyValues(generateRandomHourlyValues());
  };

  const handleUpdateCustomPoint = (hour: string, newValue: number) => {
    if (isSimulating) return;
    setCustomHourlyValues((prev) => ({
      ...prev,
      [hour]: newValue
    }));
  };

  const handleApplyProfile = (profileName: string, profileObj?: InternetProfileItem) => {
    if (isSimulating) return;
    const hadProfile = Boolean(nodeData.connectionProfile || activeProfileName);
    const savedTraffic = hadProfile && typeof nodeData.preProfileTraffic === 'number'
      ? nodeData.preProfileTraffic
      : Math.max(1, Number(nodeData.traffic) || 1000);
    const combinedReset = nodeData.activeCombinedProfileName
      ? { activeCombinedProfileName: undefined }
      : {};

    // Clicking the active profile again deselects it and restores the exact slider
    // value from before the profile was applied.
    if (activeProfileName === profileName && !profileObj) {
      performUpdate({
        connectionProfile: undefined,
        activeProfileName: '',
        preProfileTraffic: undefined,
        traffic: savedTraffic,
        ...combinedReset
      });
      return;
    }

    const profileToApply = profileObj || profiles.find((p) => p.name === profileName) || ECOMMERCE_PROFILE;
    performUpdate({
      connectionProfile: profileToApply,
      activeProfileName: profileToApply.name,
      // Switching profile to profile must not overwrite the original manual value.
      preProfileTraffic: hadProfile ? nodeData.preProfileTraffic : savedTraffic,
      traffic: profileToApply.hourly['00:00'] || 1000,
      ...combinedReset
    });
  };

  const handleOpenDetails = (profileName: string) => {
    if (isSimulating) return;
    const target = profiles.find((p) => p.name === profileName) || ECOMMERCE_PROFILE;
    const detailObj = { ...target, hourly: { ...target.hourly } };
    setDetailProfile(detailObj);
    setDetailSourceProfileName(target.name);
    prepareDetailTracking(detailObj, target.name);
    setViewMode('details');
  };

  const handleUpdateDetailPoint = (hour: string, newValue: number) => {
    if (isSimulating) return;
    setDetailProfile((prev) => ({
      ...prev,
      // Only the built-in default profile is copied on edit. Saved user
      // profiles are edited in place so their name and identity stay intact.
      name: prev.name === ECOMMERCE_PROFILE.name ? generateCustomProfileKey() : prev.name,
      hourly: {
        ...prev.hourly,
        [hour]: newValue
      }
    }));
  };

  const handleSetDetailProfileObj = (newProfileObj: InternetProfileItem) => {
    if (isSimulating) return;
    setDetailProfile(newProfileObj);
  };

  const handleUpdateDetailName = (newName: string) => {
    if (isSimulating) return;
    setDetailProfile((prev) => ({
      ...prev,
      name: newName
    }));
  };

  const handleSaveAndApplyDetailProfile = async () => {
    if (isSimulating || detailNameConflict || !detailProfile.name.trim()) return;

    cancelPendingAutoSave();
    setAutoSaveStatus('saving');

    const profileToSave = buildInternetProfile(detailProfile.name, detailProfile.hourly);
    const saveSucceeded = await saveInternetProfileSafely(profileToSave);
    if (!saveSucceeded) {
      setAutoSaveStatus('error');
      return;
    }

    await cleanupRenamedInternetProfile(detailSourceProfileName, profileToSave.name);
    setAutoSaveStatus('idle');
    await fetchProfiles();
    handleApplyProfile(profileToSave.name, profileToSave);
    setViewMode('grid');
  };

  const handleSaveCustomProfile = async () => {
    if (isSimulating || customNameConflict || !newProfileName.trim()) return;

    setActionError('');
    const newProfile = buildInternetProfile(newProfileName, customHourlyValues);

    const saveSucceeded = await saveInternetProfileSafely(newProfile);
    if (!saveSucceeded) {
      setActionError('Failed to save profile. Please try again.');
      return;
    }

    void fetchProfiles();
    handleApplyProfile(newProfile.name, newProfile);
    setViewMode('grid');
    setNewProfileName('');
  };

  const handleDeleteProfile = async (name: string) => {
    if (isSimulating || name === ECOMMERCE_PROFILE.name) return;

    setActionError('');
    const deleteSucceeded = await deleteInternetProfileSafely(name);
    if (!deleteSucceeded) {
      setActionError('Failed to delete profile. Please try again.');
      return;
    }

    void fetchProfiles();
    if (activeProfileName === name) {
      handleApplyProfile(ECOMMERCE_PROFILE.name);
    }
    if (detailProfile.name === name) {
      setViewMode('grid');
    }
  };

  return {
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
  };
};
