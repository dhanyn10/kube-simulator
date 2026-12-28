import { useEffect, useState, type ChangeEvent } from 'react';
import { Gauge } from 'lucide-react';
import type { TrafficWeightProfile } from '@/types';
import { classNames } from '@/lib/utils';
import { loadTrafficWeightProfiles } from './trafficWeightProfilePersistence';
import {
  TRAFFIC_WEIGHT_PRESETS,
  cloneTrafficWeightProfile,
  mergeTrafficWeightProfiles,
} from './trafficWeightProfilePresets';

interface InternetProfileTrafficWeightIncludeProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly isDark: boolean;
  readonly isSimulating: boolean;
}

/**
 * Compact optional weight-profile selector shown inside the Traffic tab.
 * Lets the user optionally pair a traffic profile with an available weight
 * profile (preset or saved custom) without switching to the Weight tab.
 */
export const InternetProfileTrafficWeightInclude = ({
  selectedNode,
  performUpdate,
  isDark,
  isSimulating,
}: InternetProfileTrafficWeightIncludeProps) => {
  const [profiles, setProfiles] = useState<TrafficWeightProfile[]>(TRAFFIC_WEIGHT_PRESETS);
  const activeWeightProfile: TrafficWeightProfile | undefined =
    selectedNode?.data?.trafficWeightProfile;
  const activeProfileName = activeWeightProfile?.name || '';
  const hasActiveCombinedProfile = Boolean(selectedNode?.data?.activeCombinedProfileName);

  useEffect(() => {
    let isMounted = true;
    void loadTrafficWeightProfiles().then((saved) => {
      if (isMounted) setProfiles(mergeTrafficWeightProfiles(saved));
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const options =
    activeWeightProfile && !profiles.some((profile) => profile.name === activeWeightProfile.name)
      ? [...profiles, activeWeightProfile]
      : profiles;

  /** Applies a weight profile update and clears any active combined profile marker. */
  const applyWeightUpdate = (profile: TrafficWeightProfile | undefined) => {
    const updates: Record<string, unknown> = { trafficWeightProfile: profile };
    if (hasActiveCombinedProfile) {
      updates.activeCombinedProfileName = undefined;
    }
    performUpdate(updates);
  };

  /** Handles selecting a preset/custom weight profile or clearing it to None. */
  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    if (isSimulating) return;
    const selectedName = event.target.value;
    if (!selectedName) {
      applyWeightUpdate(undefined);
      return;
    }
    const profile = options.find((item) => item.name === selectedName);
    if (profile) {
      applyWeightUpdate(cloneTrafficWeightProfile(profile));
    }
  };

  return (
    <div
      data-testid="traffic-weight-include"
      className={classNames(
        'flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border',
        isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Gauge size={13} className="text-blue-500 shrink-0" />
        <span
          className={classNames(
            'text-[11px] font-bold',
            isDark ? 'text-slate-200' : 'text-slate-700'
          )}
        >
          Include Weight Profile
        </span>
        <span
          className={classNames(
            'text-[8px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded',
            isDark
              ? 'bg-slate-800 text-slate-400 border border-slate-700'
              : 'bg-white text-slate-500 border border-slate-300'
          )}
        >
          Optional
        </span>
      </div>
      <select
        data-testid="traffic-weight-include-select"
        aria-label="Include Weight Profile"
        value={activeProfileName}
        onChange={handleChange}
        disabled={isSimulating}
        title={
          isSimulating
            ? 'Pause or stop simulation to change the weight profile'
            : 'Optionally combine a weight profile with the selected traffic profile'
        }
        className={classNames(
          'text-[11px] font-semibold rounded-md border px-2 py-1 max-w-[200px] outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed',
          isDark
            ? 'bg-slate-950 border-slate-700 text-slate-200'
            : 'bg-white border-slate-300 text-slate-700'
        )}
      >
        <option value="">None (Uniform ×1)</option>
        {options.map((profile) => (
          <option key={profile.name} value={profile.name}>
            {profile.name}
          </option>
        ))}
      </select>
    </div>
  );
};
