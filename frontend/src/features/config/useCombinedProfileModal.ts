import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CombinedProfile, TrafficWeightProfile } from '@/types';
import type { InternetProfileItem } from '@/features/ui/kubechart';
import { useFlowStore } from '@/store';
import { calculateExpectedTrafficWeight } from '@/domain/k8s/trafficWeight';
import { ECOMMERCE_PROFILE } from './internetProfileGenerators';
import { generateCombinedProfileKey } from './combinedProfileGenerators';
import { loadInternetProfiles } from './internetProfilePersistence';
import {
  TRAFFIC_WEIGHT_PRESETS,
  cloneTrafficWeightProfile,
  mergeTrafficWeightProfiles,
} from './trafficWeightProfilePresets';
import { loadTrafficWeightProfiles } from './trafficWeightProfilePersistence';
import {
  buildCombinedProfile,
  deleteCombinedProfileSafely,
  loadCombinedProfiles,
  saveCombinedProfileSafely,
} from './combinedProfilePersistence';
import { hasSameProfileStorageKey, sanitizeProfileFilename } from './profileStorageKey';

/**
 * Option value prefix used only when a frozen edit snapshot shares its name
 * with a live profile, so both stay selectable in the dropdown.
 */
const SNAPSHOT_VALUE_PREFIX = '__snapshot__:';

type CombinedProfileOption = {
  readonly value: string;
  readonly label: string;
};

/** Returns the select value for a snapshot, disambiguated when a live name collides. */
const getSnapshotValue = (name: string, hasLiveCollision: boolean): string =>
  hasLiveCollision ? `${SNAPSHOT_VALUE_PREFIX}${name}` : name;

/** Returns the highest finite hourly traffic value in a profile, or 0 if none. */
const getPeakHourlyTraffic = (profile: InternetProfileItem | null): number => {
  if (!profile) return 0;
  return Object.values(profile.hourly || {}).reduce((peak, value) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.max(peak, numeric) : peak;
  }, 0);
};

/**
 * Loads, saves, applies and deletes combined traffic + weight profiles.
 */
export const useCombinedProfileModal = (
  isOpen: boolean,
  selectedNode: any,
  performUpdate: (updates: any) => void
) => {
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const nodeData = selectedNode?.data || {};
  const activeCombinedProfileName = String(nodeData.activeCombinedProfileName || '');

  const [trafficProfiles, setTrafficProfiles] = useState<InternetProfileItem[]>([ECOMMERCE_PROFILE]);
  const [weightProfiles, setWeightProfiles] = useState<TrafficWeightProfile[]>(TRAFFIC_WEIGHT_PRESETS);
  const [combinedProfiles, setCombinedProfiles] = useState<CombinedProfile[]>([]);
  const [formName, setFormName] = useState(() => generateCombinedProfileKey());
  const [selectedTrafficName, setSelectedTrafficName] = useState(ECOMMERCE_PROFILE.name);
  const [selectedWeightName, setSelectedWeightName] = useState(TRAFFIC_WEIGHT_PRESETS[0].name);
  const [editingSourceName, setEditingSourceName] = useState<string | null>(null);
  const [sourceTrafficSnapshot, setSourceTrafficSnapshot] = useState<InternetProfileItem | null>(null);
  const [sourceWeightSnapshot, setSourceWeightSnapshot] = useState<TrafficWeightProfile | null>(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const fetchProfiles = useCallback(async () => {
    const [savedTraffic, savedWeights, savedCombined] = await Promise.all([
      loadInternetProfiles(),
      loadTrafficWeightProfiles(),
      loadCombinedProfiles(),
    ]);
    const mergedTraffic = [
      ECOMMERCE_PROFILE,
      ...savedTraffic.filter((profile) => profile.name !== ECOMMERCE_PROFILE.name),
    ];
    const mergedWeights = mergeTrafficWeightProfiles(savedWeights);
    setTrafficProfiles(mergedTraffic);
    setWeightProfiles(mergedWeights);
    setCombinedProfiles(savedCombined);
    setSelectedTrafficName((prev) =>
      mergedTraffic.some((profile) => profile.name === prev) ? prev : ECOMMERCE_PROFILE.name
    );
    setSelectedWeightName((prev) =>
      mergedWeights.some((profile) => profile.name === prev)
        ? prev
        : (mergedWeights[0]?.name || TRAFFIC_WEIGHT_PRESETS[0].name)
    );
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setEditingSourceName(null);
    setSourceTrafficSnapshot(null);
    setSourceWeightSnapshot(null);
    setFormName(generateCombinedProfileKey());
    setError('');
    void fetchProfiles();
  }, [isOpen, fetchProfiles]);

  const trafficHasLiveCollision = Boolean(
    sourceTrafficSnapshot &&
      trafficProfiles.some((profile) => profile.name === sourceTrafficSnapshot.name)
  );
  const weightHasLiveCollision = Boolean(
    sourceWeightSnapshot &&
      weightProfiles.some((profile) => profile.name === sourceWeightSnapshot.name)
  );
  const trafficSnapshotValue = sourceTrafficSnapshot
    ? getSnapshotValue(sourceTrafficSnapshot.name, trafficHasLiveCollision)
    : '';
  const weightSnapshotValue = sourceWeightSnapshot
    ? getSnapshotValue(sourceWeightSnapshot.name, weightHasLiveCollision)
    : '';

  const trafficOptions = useMemo<CombinedProfileOption[]>(() => {
    const options = trafficProfiles.map((profile) => ({
      value: profile.name,
      label: profile.name,
    }));
    if (!sourceTrafficSnapshot) return options;
    return [
      ...options,
      {
        value: trafficSnapshotValue,
        label: `${sourceTrafficSnapshot.name} (snapshot)`,
      },
    ];
  }, [trafficProfiles, sourceTrafficSnapshot, trafficSnapshotValue]);

  const weightOptions = useMemo<CombinedProfileOption[]>(() => {
    const options = weightProfiles.map((profile) => ({
      value: profile.name,
      label: profile.name,
    }));
    if (!sourceWeightSnapshot) return options;
    return [
      ...options,
      {
        value: weightSnapshotValue,
        label: `${sourceWeightSnapshot.name} (snapshot)`,
      },
    ];
  }, [weightProfiles, sourceWeightSnapshot, weightSnapshotValue]);

  const selectedTraffic = useMemo<InternetProfileItem | null>(() => {
    if (sourceTrafficSnapshot && selectedTrafficName === trafficSnapshotValue) {
      return sourceTrafficSnapshot;
    }
    return trafficProfiles.find((profile) => profile.name === selectedTrafficName) || null;
  }, [trafficProfiles, selectedTrafficName, sourceTrafficSnapshot, trafficSnapshotValue]);

  const selectedWeight = useMemo<TrafficWeightProfile | null>(() => {
    if (sourceWeightSnapshot && selectedWeightName === weightSnapshotValue) {
      return sourceWeightSnapshot;
    }
    return weightProfiles.find((profile) => profile.name === selectedWeightName) || null;
  }, [weightProfiles, selectedWeightName, sourceWeightSnapshot, weightSnapshotValue]);

  const trimmedName = formName.trim();
  const trimmedKey = trimmedName ? sanitizeProfileFilename(trimmedName) : '';
  const conflictingProfile = trimmedName
    ? combinedProfiles.find(
        (profile) =>
          profile.name !== editingSourceName &&
          sanitizeProfileFilename(profile.name) === trimmedKey
      )
    : undefined;
  let nameError = '';
  if (conflictingProfile) {
    nameError =
      conflictingProfile.name === trimmedName
        ? `A combined profile named "${trimmedName}" already exists.`
        : `The name "${trimmedName}" conflicts with "${conflictingProfile.name}" because both use the same profile file.`;
  }

  const expectedWeight = calculateExpectedTrafficWeight(selectedWeight);
  const peakTraffic = getPeakHourlyTraffic(selectedTraffic);
  const effectivePeakTraffic = Math.round(peakTraffic * expectedWeight);

  /** Applies both snapshots from a combined profile to the selected Internet node. */
  const applyCombinedProfile = (profile: CombinedProfile) => {
    if (isSimulating) return;
    const hadProfile = Boolean(nodeData.connectionProfile || nodeData.activeProfileName);
    const savedTraffic =
      hadProfile && typeof nodeData.preProfileTraffic === 'number'
        ? nodeData.preProfileTraffic
        : Math.max(1, Number(nodeData.traffic) || 1000);
    const trafficSnapshot = {
      name: profile.trafficProfile.name,
      hourly: { ...profile.trafficProfile.hourly },
      ...(profile.trafficProfile.daily ? { daily: { ...profile.trafficProfile.daily } } : {}),
      ...(typeof profile.trafficProfile.timestamp === 'number'
        ? { timestamp: profile.trafficProfile.timestamp }
        : {}),
    };
    performUpdate({
      connectionProfile: trafficSnapshot,
      activeProfileName: trafficSnapshot.name,
      trafficWeightProfile: cloneTrafficWeightProfile(profile.weightProfile),
      activeCombinedProfileName: profile.name,
      preProfileTraffic: hadProfile ? nodeData.preProfileTraffic : savedTraffic,
      traffic: trafficSnapshot.hourly['00:00'] || 1000,
    });
  };

  /** Finds and applies a saved combined profile by name. */
  const handleApplyCombined = (name: string) => {
    if (isSimulating) return;
    setError('');
    const profile = combinedProfiles.find((item) => item.name === name);
    if (profile) applyCombinedProfile(profile);
  };

  /** Loads a saved combined profile into the form while keeping its snapshots. */
  const handleEditCombined = (name: string) => {
    if (isSimulating) return;
    const profile = combinedProfiles.find((item) => item.name === name);
    if (!profile) return;
    setError('');
    setEditingSourceName(profile.name);
    setSourceTrafficSnapshot(profile.trafficProfile);
    setSourceWeightSnapshot(profile.weightProfile);
    setFormName(profile.name);
    const trafficName = profile.trafficProfile.name;
    const weightName = profile.weightProfile.name;
    const trafficHasLive = trafficProfiles.some((item) => item.name === trafficName);
    const weightHasLive = weightProfiles.some((item) => item.name === weightName);
    setSelectedTrafficName(getSnapshotValue(trafficName, trafficHasLive));
    setSelectedWeightName(getSnapshotValue(weightName, weightHasLive));
  };

  /** Exits edit mode and resets the form to new-profile defaults. */
  const handleCancelEdit = () => {
    setEditingSourceName(null);
    setSourceTrafficSnapshot(null);
    setSourceWeightSnapshot(null);
    setFormName(generateCombinedProfileKey());
    setError('');
    setSelectedTrafficName(ECOMMERCE_PROFILE.name);
    setSelectedWeightName(TRAFFIC_WEIGHT_PRESETS[0].name);
  };

  /** Saves the current traffic/weight pairing, applies it, and reports success. */
  const handleSaveAndApply = async (): Promise<boolean> => {
    if (isSimulating || isSaving || nameError || !trimmedName) return false;
    if (!selectedTraffic || !selectedWeight) return false;

    setIsSaving(true);
    setError('');
    const profile = buildCombinedProfile(trimmedName, selectedTraffic, selectedWeight);
    const saved = await saveCombinedProfileSafely(profile);
    if (!saved) {
      setError('Failed to save combined profile. Please try again.');
      setIsSaving(false);
      return false;
    }

    let oldDeleteFailed = false;
    const previousName = editingSourceName;
    const isRename = previousName !== null && previousName !== profile.name;
    const sameStorageFile =
      previousName !== null && hasSameProfileStorageKey(previousName, profile.name);
    if (isRename && previousName !== null && !sameStorageFile) {
      oldDeleteFailed = !(await deleteCombinedProfileSafely(previousName));
    }

    await fetchProfiles();
    setEditingSourceName(null);
    setSourceTrafficSnapshot(null);
    setSourceWeightSnapshot(null);
    setFormName(generateCombinedProfileKey());
    applyCombinedProfile(profile);
    setError(
      oldDeleteFailed
        ? `Saved "${profile.name}", but the previous profile could not be removed.`
        : ''
    );
    setIsSaving(false);
    return true;
  };

  /** Deletes a saved combined profile and clears active selection when needed. */
  const handleDeleteCombined = async (name: string) => {
    if (isSimulating) return;
    setError('');
    const deleted = await deleteCombinedProfileSafely(name);
    if (!deleted) {
      setError(`Failed to delete combined profile "${name}". Please try again.`);
      return;
    }
    await fetchProfiles();
    if (editingSourceName === name) {
      setEditingSourceName(null);
      setSourceTrafficSnapshot(null);
      setSourceWeightSnapshot(null);
      setFormName(generateCombinedProfileKey());
    }
    if (activeCombinedProfileName === name) {
      performUpdate({ activeCombinedProfileName: undefined });
    }
  };

  return {
    isSimulating,
    combinedProfiles,
    activeCombinedProfileName,
    trafficOptions,
    weightOptions,
    formName,
    setFormName,
    selectedTrafficName,
    setSelectedTrafficName,
    selectedWeightName,
    setSelectedWeightName,
    selectedTraffic,
    selectedWeight,
    editingSourceName,
    nameError,
    error,
    isSaving,
    expectedWeight,
    peakTraffic,
    effectivePeakTraffic,
    handleApplyCombined,
    handleEditCombined,
    handleCancelEdit,
    handleSaveAndApply,
    handleDeleteCombined,
  };
};
