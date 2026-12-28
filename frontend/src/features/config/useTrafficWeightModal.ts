import { useCallback, useEffect, useState } from 'react';
import type { TrafficWeightProfile } from '@/types';
import { useFlowStore } from '@/store';
import {
  PRESET_TRAFFIC_WEIGHT_NAMES,
  TRAFFIC_WEIGHT_PRESETS,
  cloneTrafficWeightProfile,
  createCustomTrafficWeightProfile,
  mergeTrafficWeightProfiles,
  resolveTrafficWeightProfileName,
} from './trafficWeightProfilePresets';
import {
  buildTrafficWeightProfile,
  deleteTrafficWeightProfileSafely,
  loadTrafficWeightProfiles,
  saveTrafficWeightProfileSafely,
} from './trafficWeightProfilePersistence';

/**
 * Loads, applies, saves and deletes Internet traffic weight/mix profiles.
 */
export const useTrafficWeightModal = (
  isOpen: boolean,
  selectedNode: any,
  performUpdate: (updates: any) => void
) => {
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const [profiles, setProfiles] = useState<TrafficWeightProfile[]>(TRAFFIC_WEIGHT_PRESETS);
  const [draft, setDraft] = useState<TrafficWeightProfile | null>(null);
  const [editingSourceName, setEditingSourceName] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const activeProfile: TrafficWeightProfile | undefined = selectedNode?.data?.trafficWeightProfile;
  const activeProfileName = activeProfile?.name || '';
  const hasActiveCombinedProfile = Boolean(selectedNode?.data?.activeCombinedProfileName);
  const withCombinedReset = useCallback(
    (updates: Record<string, unknown>) =>
      hasActiveCombinedProfile ? { ...updates, activeCombinedProfileName: undefined } : updates,
    [hasActiveCombinedProfile]
  );

  const resolvedDraftName = draft ? resolveTrafficWeightProfileName(draft.name) : '';
  const isNameConflict = Boolean(
    draft &&
      resolvedDraftName &&
      profiles.some(
        (profile) => profile.name === resolvedDraftName && profile.name !== editingSourceName
      )
  );
  const nameError = isNameConflict
    ? `A weight profile named "${resolvedDraftName}" already exists.`
    : '';

  const fetchProfiles = useCallback(async () => {
    const saved = await loadTrafficWeightProfiles();
    setProfiles(mergeTrafficWeightProfiles(saved));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(null);
    setEditingSourceName(null);
    setSaveError('');
    void fetchProfiles();
  }, [isOpen, fetchProfiles]);

  const applyProfileObject = useCallback((profile: TrafficWeightProfile) => {
    performUpdate(withCombinedReset({ trafficWeightProfile: cloneTrafficWeightProfile(profile) }));
  }, [performUpdate, withCombinedReset]);

  const handleApplyProfile = useCallback((profileName: string) => {
    if (isSimulating) return;
    setSaveError('');
    const profile = profiles.find((item) => item.name === profileName);
    if (profile) applyProfileObject(profile);
  }, [isSimulating, profiles, applyProfileObject]);

  const handleClearProfile = useCallback(() => {
    if (isSimulating) return;
    setSaveError('');
    performUpdate(withCombinedReset({ trafficWeightProfile: undefined }));
  }, [isSimulating, performUpdate, withCombinedReset]);

  const handleCreateCustom = useCallback(() => {
    if (isSimulating) return;
    setSaveError('');
    setEditingSourceName(null);
    setDraft(createCustomTrafficWeightProfile());
  }, [isSimulating]);

  const handleEditProfile = useCallback((profileName: string) => {
    if (isSimulating) return;
    const profile = profiles.find((item) => item.name === profileName);
    if (!profile) return;
    setSaveError('');
    const copy = cloneTrafficWeightProfile(profile);
    if (PRESET_TRAFFIC_WEIGHT_NAMES.has(profile.name)) {
      copy.name = `${profile.name} Custom`;
    }
    setEditingSourceName(profile.name);
    setDraft(copy);
  }, [isSimulating, profiles]);

  const handleSaveDraft = useCallback(async (): Promise<boolean> => {
    if (!draft || isSimulating || isNameConflict || isSaving) return false;
    const finalName = resolveTrafficWeightProfileName(draft.name);
    const profile = buildTrafficWeightProfile(finalName, draft.entries);
    if (!profile.name || profile.entries.length === 0) return false;

    setIsSaving(true);
    setSaveError('');
    const saveSucceeded = await saveTrafficWeightProfileSafely(profile);
    if (!saveSucceeded) {
      setIsSaving(false);
      setSaveError('Failed to save weight profile. Please try again.');
      return false;
    }

    let oldProfileDeleteFailed = false;
    if (
      editingSourceName &&
      editingSourceName !== profile.name &&
      !PRESET_TRAFFIC_WEIGHT_NAMES.has(editingSourceName)
    ) {
      const deleteSucceeded = await deleteTrafficWeightProfileSafely(editingSourceName);
      oldProfileDeleteFailed = !deleteSucceeded;
    }

    await fetchProfiles();
    applyProfileObject(profile);
    setDraft(null);
    setEditingSourceName(null);
    setSaveError(
      oldProfileDeleteFailed
        ? `Saved "${profile.name}", but the previous profile could not be removed.`
        : ''
    );
    setIsSaving(false);
    return true;
  }, [
    draft,
    isSimulating,
    isNameConflict,
    isSaving,
    editingSourceName,
    fetchProfiles,
    applyProfileObject,
  ]);

  const handleDeleteProfile = useCallback(async (name: string) => {
    if (isSimulating || PRESET_TRAFFIC_WEIGHT_NAMES.has(name)) return;
    setSaveError('');
    const deleteSucceeded = await deleteTrafficWeightProfileSafely(name);
    if (!deleteSucceeded) {
      setSaveError(`Failed to delete weight profile "${name}". Please try again.`);
      return;
    }
    await fetchProfiles();
    if (activeProfileName === name) {
      performUpdate(withCombinedReset({ trafficWeightProfile: undefined }));
    }
  }, [isSimulating, activeProfileName, fetchProfiles, performUpdate, withCombinedReset]);

  return {
    profiles,
    activeProfileName,
    draft,
    setDraft,
    nameError,
    saveError,
    isSaving,
    isSimulating,
    fetchProfiles,
    handleApplyProfile,
    handleClearProfile,
    handleCreateCustom,
    handleEditProfile,
    handleSaveDraft,
    handleDeleteProfile,
  };
};
