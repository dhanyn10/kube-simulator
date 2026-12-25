import { useCallback, useEffect, useState } from 'react';
import type { TrafficWeightProfile } from '@/types';
import { useFlowStore } from '@/store';
import {
  PRESET_TRAFFIC_WEIGHT_NAMES,
  TRAFFIC_WEIGHT_PRESETS,
  cloneTrafficWeightProfile,
  createCustomTrafficWeightProfile,
} from './trafficWeightProfilePresets';
import {
  buildTrafficWeightProfile,
  deleteTrafficWeightProfileSafely,
  loadTrafficWeightProfiles,
  saveTrafficWeightProfileSafely,
} from './trafficWeightProfilePersistence';

const mergeProfiles = (saved: TrafficWeightProfile[]): TrafficWeightProfile[] => {
  const presetNames = new Set(TRAFFIC_WEIGHT_PRESETS.map((profile) => profile.name));
  const customProfiles = saved.filter((profile) => !presetNames.has(profile.name));
  return [...TRAFFIC_WEIGHT_PRESETS, ...customProfiles];
};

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
  const [isSaving, setIsSaving] = useState(false);

  const activeProfile: TrafficWeightProfile | undefined = selectedNode?.data?.trafficWeightProfile;
  const activeProfileName = activeProfile?.name || '';

  const fetchProfiles = useCallback(async () => {
    const saved = await loadTrafficWeightProfiles();
    setProfiles(mergeProfiles(saved));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(null);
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
    setDraft(copy);
  }, [isSimulating, profiles]);

  const handleSaveDraft = useCallback(async (): Promise<boolean> => {
    if (!draft || isSimulating) return false;
    const profile = buildTrafficWeightProfile(draft.name, draft.entries);
    if (!profile.name || profile.entries.length === 0) return false;
    if (PRESET_TRAFFIC_WEIGHT_NAMES.has(profile.name)) {
      profile.name = `${profile.name} Custom`;
    }

    setIsSaving(true);
    await saveTrafficWeightProfileSafely(profile);
    await fetchProfiles();
    applyProfileObject(profile);
    setDraft(null);
    setIsSaving(false);
    return true;
  }, [draft, isSimulating, fetchProfiles, applyProfileObject]);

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
