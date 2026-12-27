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

  const activeProfile: TrafficWeightProfile | undefined = selectedNode?.data?.trafficWeightProfile;
  const activeProfileName = activeProfile?.name || '';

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
    void fetchProfiles();
  }, [isOpen, fetchProfiles]);

  const applyProfileObject = useCallback((profile: TrafficWeightProfile) => {
    performUpdate({ trafficWeightProfile: cloneTrafficWeightProfile(profile) });
  }, [performUpdate]);

  const handleApplyProfile = useCallback((profileName: string) => {
    if (isSimulating) return;
    const profile = profiles.find((item) => item.name === profileName);
    if (profile) applyProfileObject(profile);
  }, [isSimulating, profiles, applyProfileObject]);

  const handleClearProfile = useCallback(() => {
    if (isSimulating) return;
    performUpdate({ trafficWeightProfile: undefined });
  }, [isSimulating, performUpdate]);

  const handleCreateCustom = useCallback(() => {
    if (isSimulating) return;
    setEditingSourceName(null);
    setDraft(createCustomTrafficWeightProfile());
  }, [isSimulating]);

  const handleEditProfile = useCallback((profileName: string) => {
    if (isSimulating) return;
    const profile = profiles.find((item) => item.name === profileName);
    if (!profile) return;
    const copy = cloneTrafficWeightProfile(profile);
    if (PRESET_TRAFFIC_WEIGHT_NAMES.has(profile.name)) {
      copy.name = `${profile.name} Custom`;
    }
    setEditingSourceName(profile.name);
    setDraft(copy);
  }, [isSimulating, profiles]);

  const handleSaveDraft = useCallback(async (): Promise<boolean> => {
    if (!draft || isSimulating || isNameConflict) return false;
    const finalName = resolveTrafficWeightProfileName(draft.name);
    const profile = buildTrafficWeightProfile(finalName, draft.entries);
    if (!profile.name || profile.entries.length === 0) return false;

    setIsSaving(true);
    const saveSucceeded = await saveTrafficWeightProfileSafely(profile);
    if (
      saveSucceeded &&
      editingSourceName &&
      editingSourceName !== profile.name &&
      !PRESET_TRAFFIC_WEIGHT_NAMES.has(editingSourceName)
    ) {
      await deleteTrafficWeightProfileSafely(editingSourceName);
    }
    await fetchProfiles();
    applyProfileObject(profile);
    setDraft(null);
    setEditingSourceName(null);
    setIsSaving(false);
    return true;
  }, [draft, isSimulating, isNameConflict, editingSourceName, fetchProfiles, applyProfileObject]);

  const handleDeleteProfile = useCallback(async (name: string) => {
    if (isSimulating || PRESET_TRAFFIC_WEIGHT_NAMES.has(name)) return;
    await deleteTrafficWeightProfileSafely(name);
    await fetchProfiles();
    if (activeProfileName === name) {
      performUpdate({ trafficWeightProfile: undefined });
    }
  }, [isSimulating, activeProfileName, fetchProfiles, performUpdate]);

  return {
    profiles,
    activeProfileName,
    draft,
    setDraft,
    nameError,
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
