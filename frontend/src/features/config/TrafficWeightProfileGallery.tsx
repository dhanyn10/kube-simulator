import { Check, Gauge, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { TrafficWeightProfile } from '@/types';
import { classNames } from '@/lib/utils';
import { calculateExpectedTrafficWeight } from '@/domain/k8s/trafficWeight';
import { PRESET_TRAFFIC_WEIGHT_NAMES } from './trafficWeightProfilePresets';

interface TrafficWeightProfileGalleryProps {
  readonly profiles: TrafficWeightProfile[];
  readonly activeProfileName: string;
  readonly saveError?: string;
  readonly colorMode: string;
  readonly isSimulating: boolean;
  readonly onApplyProfile: (name: string) => void;
  readonly onEditProfile: (name: string) => void;
  readonly onDeleteProfile: (name: string) => Promise<void>;
  readonly onClearProfile: () => void;
  readonly onCreateCustom: () => void;
}

const formatProbability = (probability: number): string => `${Math.round(probability * 100)}%`;
const formatWeight = (weight: number): string => `${Number(weight.toFixed(2))}×`;

const getApplyButtonStateClass = (isApplied: boolean, colorMode: string): string => {
  if (isApplied) return 'border-blue-500 bg-blue-500/15 text-blue-400';
  if (colorMode === 'dark') return 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700';
  return 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200';
};

const getCardStateClass = (isApplied: boolean, isDark: boolean): string => {
  if (isApplied) {
    if (isDark) return 'bg-slate-900 border-blue-500 shadow-md shadow-blue-500/20';
    return 'bg-blue-50 border-blue-500';
  }
  if (isDark) return 'bg-slate-950/70 border-slate-800';
  return 'bg-white border-slate-200';
};

const ProfileEntries = ({ profile, isDark }: { readonly profile: TrafficWeightProfile; readonly isDark: boolean }) => (
  <div className="space-y-1">
    {profile.entries.map((entry, index) => (
      <div
        key={`${profile.name}-${entry.id}-${index}`}
        className={classNames(
          'flex items-center justify-between gap-2 text-[10px] rounded px-2 py-1',
          isDark ? 'bg-slate-900/70 text-slate-300' : 'bg-slate-50 text-slate-600'
        )}
      >
        <span className="truncate">{entry.label}</span>
        <span className="font-mono shrink-0">
          <span className="text-slate-500">{formatProbability(entry.probability)}</span>
          <span className="mx-1 text-blue-500">×</span>
          <span className={isDark ? 'text-blue-300 font-bold' : 'text-blue-600 font-bold'}>
            {formatWeight(entry.weight)}
          </span>
        </span>
      </div>
    ))}
  </div>
);

const ProfileCardActions = ({
  profileName,
  isApplied,
  isPreset,
  isSimulating,
  colorMode,
  onApplyProfile,
  onEditProfile,
  onDeleteProfile,
}: {
  readonly profileName: string;
  readonly isApplied: boolean;
  readonly isPreset: boolean;
  readonly isSimulating: boolean;
  readonly colorMode: string;
  readonly onApplyProfile: (name: string) => void;
  readonly onEditProfile: (name: string) => void;
  readonly onDeleteProfile: (name: string) => Promise<void>;
}) => (
  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-700/40">
    <button
      type="button"
      onClick={() => onApplyProfile(profileName)}
      disabled={isSimulating}
      data-testid={`apply-traffic-weight-${profileName}`}
      className={classNames(
        'flex-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 border transition-colors',
        getApplyButtonStateClass(isApplied, colorMode),
        isSimulating && 'opacity-50 cursor-not-allowed'
      )}
    >
      <Check size={12} />
      <span>{isApplied ? 'Applied' : 'Apply'}</span>
    </button>
    <button
      type="button"
      onClick={() => onEditProfile(profileName)}
      disabled={isSimulating}
      title="Edit or use as template"
      aria-label={`Edit ${profileName}`}
      className="p-1.5 rounded-lg border border-slate-700/60 text-slate-400 hover:text-blue-400 hover:border-blue-500/50 transition-colors disabled:opacity-50"
    >
      <Pencil size={12} />
    </button>
    {!isPreset && (
      <button
        type="button"
        onClick={() => void onDeleteProfile(profileName)}
        disabled={isSimulating}
        title="Delete saved profile"
        aria-label={`Delete ${profileName}`}
        className="p-1.5 rounded-lg border border-slate-700/60 text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
      >
        <Trash2 size={12} />
      </button>
    )}
  </div>
);

const ProfileCard = ({
  profile,
  activeProfileName,
  colorMode,
  isSimulating,
  onApplyProfile,
  onEditProfile,
  onDeleteProfile,
}: {
  readonly profile: TrafficWeightProfile;
  readonly activeProfileName: string;
  readonly colorMode: string;
  readonly isSimulating: boolean;
  readonly onApplyProfile: (name: string) => void;
  readonly onEditProfile: (name: string) => void;
  readonly onDeleteProfile: (name: string) => Promise<void>;
}) => {
  const isDark = colorMode === 'dark';
  const isApplied = profile.name === activeProfileName;
  const isPreset = PRESET_TRAFFIC_WEIGHT_NAMES.has(profile.name);
  const expectedWeight = calculateExpectedTrafficWeight(profile);

  return (
    <div
      data-testid={`traffic-weight-card-${profile.name}`}
      className={classNames(
        'p-3 rounded-xl border flex flex-col gap-2 transition-all',
        getCardStateClass(isApplied, isDark)
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className={classNames(
            'text-[8px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded',
            isPreset ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
          )}>
            {isPreset ? 'Preset' : 'Custom'}
          </span>
          <h4 className={classNames('text-xs font-bold mt-1', isDark ? 'text-slate-100' : 'text-slate-800')}>
            {profile.name}
          </h4>
        </div>
        <span
          title="Probability-weighted average traffic multiplier"
          className={classNames(
            'text-[10px] font-mono font-bold px-2 py-1 rounded-lg border shrink-0',
            isDark ? 'border-blue-500/40 bg-blue-500/10 text-blue-300' : 'border-blue-200 bg-blue-50 text-blue-700'
          )}
        >
          avg {formatWeight(expectedWeight)}
        </span>
      </div>

      <ProfileEntries profile={profile} isDark={isDark} />

      <div className="text-[9px] text-slate-500 font-mono">
        effective = internet traffic × selected weight, then load-balanced
      </div>

      <ProfileCardActions
        profileName={profile.name}
        isApplied={isApplied}
        isPreset={isPreset}
        isSimulating={isSimulating}
        colorMode={colorMode}
        onApplyProfile={onApplyProfile}
        onEditProfile={onEditProfile}
        onDeleteProfile={onDeleteProfile}
      />
    </div>
  );
};

/**
 * Gallery of built-in and saved traffic weight/mix profiles.
 */
export const TrafficWeightProfileGallery = ({
  profiles,
  activeProfileName,
  saveError,
  colorMode,
  isSimulating,
  onApplyProfile,
  onEditProfile,
  onDeleteProfile,
  onClearProfile,
  onCreateCustom,
}: TrafficWeightProfileGalleryProps) => {
  const isDark = colorMode === 'dark';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-700/50">
        <div className="flex items-center gap-2 text-[10px]">
          <Gauge size={15} className="text-blue-500" />
          <span className={classNames('font-bold uppercase tracking-wider', isDark ? 'text-slate-300' : 'text-slate-700')}>
            Weight Profiles
          </span>
          <span className="text-slate-500">
            {activeProfileName ? `Active: ${activeProfileName}` : 'Active: uniform ×1'}
          </span>
        </div>
        {activeProfileName && (
          <button
            type="button"
            onClick={onClearProfile}
            disabled={isSimulating}
            data-testid="clear-traffic-weight-btn"
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/50 flex items-center gap-1 transition-colors disabled:opacity-50"
          >
            <RotateCcw size={11} />
            <span>Clear Applied Mix</span>
          </button>
        )}
      </div>

      {saveError && (
        <div
          data-testid="traffic-weight-action-error"
          role="alert"
          className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-[10px] font-bold text-rose-400"
        >
          {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {profiles.map((profile) => (
          <ProfileCard
            key={profile.name}
            profile={profile}
            activeProfileName={activeProfileName}
            colorMode={colorMode}
            isSimulating={isSimulating}
            onApplyProfile={onApplyProfile}
            onEditProfile={onEditProfile}
            onDeleteProfile={onDeleteProfile}
          />
        ))}

        <button
          type="button"
          onClick={onCreateCustom}
          disabled={isSimulating}
          data-testid="create-traffic-weight-profile-btn"
          className={classNames(
            'p-3 min-h-[170px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-center transition-colors',
            isDark
              ? 'border-slate-700 bg-slate-950/40 text-slate-400 hover:border-blue-500/50 hover:text-blue-300'
              : 'border-slate-300 bg-slate-50 text-slate-500 hover:border-blue-400 hover:text-blue-600',
            isSimulating && 'opacity-50 cursor-not-allowed'
          )}
        >
          <span className="p-2 rounded-full bg-blue-600/20 text-blue-400">
            <Plus size={18} />
          </span>
          <span className="text-xs font-bold">Create Custom Weight Profile</span>
          <span className="text-[10px] text-slate-500">Set request types, probabilities, and load weights</span>
        </button>
      </div>
    </div>
  );
};
