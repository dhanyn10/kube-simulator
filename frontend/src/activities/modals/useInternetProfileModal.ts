import { useState, useEffect, useCallback, useRef } from 'react';
import { useFlowStore } from '@/store';
import { safeRandom } from '@/lib/utils';
import { getBackendGateway } from '@/gateway';
import { HOURS_OF_DAY, InternetProfileItem } from './internetProfileChartHelpers';

export type { InternetProfileItem };

const DEFAULT_HOURLY_PATTERN = [
  500, 300, 200, 150, 100, 200, 500, 1200,
  2200, 3100, 3800, 4200, 4500, 4300, 4000, 3800,
  3600, 3900, 4800, 5200, 4500, 3200, 2000, 1100
];

export const ECOMMERCE_PROFILE: InternetProfileItem = {
  name: 'E-Commerce Simulation',
  hourly: HOURS_OF_DAY.reduce((acc, hour, idx) => {
    acc[hour] = DEFAULT_HOURLY_PATTERN[idx];
    return acc;
  }, {} as Record<string, number>)
};

/**
 * Generates custom profile key formatted as custom-ddmmyyyyhis
 */
export const generateCustomProfileKey = (): string => {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `custom-${day}${month}${year}${hours}${minutes}${seconds}`;
};

/**
 * Generates randomized hourly traffic values for 00:00 - 23:00 (range 500 - 5000)
 */
export const generateRandomHourlyValues = (): Record<string, number> => {
  const result: Record<string, number> = {};
  HOURS_OF_DAY.forEach((hour) => {
    // Generate random value rounded to nearest 50 between 500 and 5000 using safeRandom()
    const rand = Math.floor(safeRandom() * 91) * 50 + 500;
    result[hour] = rand;
  });
  return result;
};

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
  const [isModifiedCustom, setIsModifiedCustom] = useState<boolean>(false);
  const [newProfileName, setNewProfileName] = useState<string>('');
  const [customHourlyValues, setCustomHourlyValues] = useState<Record<string, number>>(() =>
    generateRandomHourlyValues()
  );

  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [isAutoSaveEnabled, setIsAutoSaveEnabled] = useState<boolean>(true);

  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const savedStatusTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstDetailRender = useRef<boolean>(true);
  const lastSavedDetailJsonRef = useRef<string>('');
  const initialDetailProfileNameRef = useRef<string>('');
  const prevIsOpenRef = useRef<boolean>(false);

  const normalizeProfile = useCallback((p: any): InternetProfileItem => {
    if (p.hourly && Object.keys(p.hourly).length > 0) {
      return p as InternetProfileItem;
    }
    // Backward compatibility for legacy daily profiles
    const hourly: Record<string, number> = {};
    const legacyValues = p.daily ? Object.values(p.daily) as number[] : [];
    HOURS_OF_DAY.forEach((hour, idx) => {
      hourly[hour] = legacyValues[idx % Math.max(1, legacyValues.length)] || 1000;
    });
    return { name: p.name, hourly, timestamp: p.timestamp };
  }, []);

  const fetchProfiles = useCallback(async () => {
    try {
      const savedProfiles = await getBackendGateway().getInternetProfiles();
      if (Array.isArray(savedProfiles) && savedProfiles.length > 0) {
        const normalizedSaved = savedProfiles.map((p) => normalizeProfile(p));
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
  }, [normalizeProfile]);

  useEffect(() => {
    if (isOpen) {
      void fetchProfiles();
      if (!prevIsOpenRef.current) {
        setViewMode('grid');
        setIsModifiedCustom(false);
        setAutoSaveStatus('idle');
      }
    } else {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
      setAutoSaveStatus('idle');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, fetchProfiles, selectedNode]);

  const handleStartCustomProfile = () => {
    setNewProfileName(generateCustomProfileKey());
    setCustomHourlyValues(generateRandomHourlyValues());
    setViewMode('custom');
  };

  const handleRandomizeCustomValues = () => {
    setCustomHourlyValues(generateRandomHourlyValues());
  };

  const handleUpdateCustomPoint = (hour: string, newValue: number) => {
    setCustomHourlyValues((prev) => ({
      ...prev,
      [hour]: newValue
    }));
  };

  const activeProfile = profiles.find((p) => p.name === activeProfileName) || null;

  const handleApplyProfile = (profileName: string, profileObj?: InternetProfileItem) => {
    const hadProfile = Boolean(nodeData.connectionProfile || activeProfileName);
    const savedTraffic = hadProfile && typeof nodeData.preProfileTraffic === 'number'
      ? nodeData.preProfileTraffic
      : Math.max(1, Number(nodeData.traffic) || 1000);

    // Clicking the active profile again deselects it and restores the exact slider
    // value from before the profile was applied.
    if (activeProfileName === profileName && !profileObj) {
      performUpdate({
        connectionProfile: undefined,
        activeProfileName: '',
        preProfileTraffic: undefined,
        traffic: savedTraffic
      });
      return;
    }

    const profileToApply = profileObj || profiles.find((p) => p.name === profileName) || ECOMMERCE_PROFILE;
    performUpdate({
      connectionProfile: profileToApply,
      activeProfileName: profileToApply.name,
      // Switching profile to profile must not overwrite the original manual value.
      preProfileTraffic: hadProfile ? nodeData.preProfileTraffic : savedTraffic,
      traffic: profileToApply.hourly['00:00'] || 1000
    });
  };

  const handleOpenDetails = (profileName: string) => {
    const target = profiles.find((p) => p.name === profileName) || ECOMMERCE_PROFILE;
    const detailObj = { ...target, hourly: { ...target.hourly } };
    setDetailProfile(detailObj);
    initialDetailProfileNameRef.current = target.name;
    lastSavedDetailJsonRef.current = JSON.stringify(detailObj);
    setIsModifiedCustom(false);
    isFirstDetailRender.current = true;
    setAutoSaveStatus('idle');
    setViewMode('details');
  };

  const handleUpdateDetailPoint = (hour: string, newValue: number) => {
    setDetailProfile((prev) => {
      let updatedName = prev.name;
      if (!isModifiedCustom && !prev.name.startsWith('custom-')) {
        updatedName = generateCustomProfileKey();
        setIsModifiedCustom(true);
      }
      return {
        ...prev,
        name: updatedName,
        hourly: {
          ...prev.hourly,
          [hour]: newValue
        }
      };
    });
  };

  const handleSetDetailProfileObj = (newProfileObj: InternetProfileItem) => {
    setDetailProfile(newProfileObj);
  };

  const handleUpdateDetailName = (newName: string) => {
    setDetailProfile((prev) => ({
      ...prev,
      name: newName
    }));
  };

  const executeAutoSave = useCallback(async (currentDetail: InternetProfileItem) => {
    if (!currentDetail.name.trim()) return;

    setAutoSaveStatus('saving');

    const profileToSave: InternetProfileItem = {
      name: currentDetail.name.trim(),
      hourly: { ...currentDetail.hourly },
      timestamp: Date.now()
    };

    lastSavedDetailJsonRef.current = JSON.stringify(currentDetail);

    try {
      await getBackendGateway().saveInternetProfile(
        profileToSave.name,
        JSON.stringify(profileToSave)
      );
    } catch {
      // Fallback
    }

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

      if (JSON.stringify(detailProfile) === lastSavedDetailJsonRef.current) {
        return;
      }

      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }

      autoSaveTimerRef.current = setTimeout(() => {
        void executeAutoSave(detailProfile);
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

  const handleSaveAndApplyDetailProfile = async () => {
    if (!detailProfile.name.trim()) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    const profileToSave: InternetProfileItem = {
      name: detailProfile.name.trim(),
      hourly: { ...detailProfile.hourly },
      timestamp: Date.now()
    };

    try {
      await getBackendGateway().saveInternetProfile(
        profileToSave.name,
        JSON.stringify(profileToSave)
      );
    } catch {
      // Fallback
    }

    await fetchProfiles();
    handleApplyProfile(profileToSave.name, profileToSave);
    setViewMode('grid');
  };

  const handleSaveCustomProfile = async () => {
    if (!newProfileName.trim()) return;

    const newProfile: InternetProfileItem = {
      name: newProfileName.trim(),
      hourly: { ...customHourlyValues },
      timestamp: Date.now()
    };

    try {
      await getBackendGateway().saveInternetProfile(
        newProfile.name,
        JSON.stringify(newProfile)
      );
    } catch {
      // Fallback
    }

    void fetchProfiles();
    handleApplyProfile(newProfile.name, newProfile);
    setViewMode('grid');
    setNewProfileName('');
  };

  const handleDeleteProfile = async (name: string) => {
    if (name === ECOMMERCE_PROFILE.name) return;

    try {
      await getBackendGateway().deleteInternetProfile(name);
    } catch {
      // Fallback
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
    colorMode,
    profiles,
    activeProfileName,
    activeProfile,
    viewMode,
    setViewMode,
    detailProfile,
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
