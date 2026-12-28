import { Check, Layers, Pencil, Trash2 } from 'lucide-react';
import type { CombinedProfile } from '@/types';
import { classNames } from '@/lib/utils';
import { calculateExpectedTrafficWeight } from '@/domain/k8s/trafficWeight';

interface CombinedProfileCardProps {
  readonly profile: CombinedProfile;
  readonly isApplied: boolean;
  readonly isDark: boolean;
  readonly isSimulating: boolean;
  readonly onApply: (name: string) => void;
  readonly onEdit: (name: string) => void;
  readonly onDelete: (name: string) => Promise<void>;
}

/** Returns the card surface and border styling for the applied/theme state. */
const getCardClass = (isApplied: boolean, isDark: boolean): string => {
  if (isApplied) {
    return isDark
      ? 'bg-slate-900 border-blue-500 shadow-md shadow-blue-500/20'
      : 'bg-blue-50 border-blue-500';
  }
  return isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200';
};

/** Returns the Apply button styling for the applied/theme state. */
const getApplyButtonClass = (isApplied: boolean, isDark: boolean): string => {
  if (isApplied) return 'border-blue-500 bg-blue-500/15 text-blue-400';
  return isDark
    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
    : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200';
};

/**
 * Card for a saved combined traffic + weight profile snapshot.
 */
export const CombinedProfileCard = ({
  profile,
  isApplied,
  isDark,
  isSimulating,
  onApply,
  onEdit,
  onDelete,
}: CombinedProfileCardProps) => {
  const expectedWeight = calculateExpectedTrafficWeight(profile.weightProfile);
  const peakTraffic = Object.values(profile.trafficProfile.hourly || {}).reduce(
    (peak, value) => Math.max(peak, Number(value) || 0),
    0
  );
  const effectivePeak = Math.round(peakTraffic * expectedWeight);

  return (
    <div
      data-testid={`combined-profile-card-${profile.name}`}
      className={classNames(
        'p-3 rounded-xl border flex flex-col gap-2 transition-all',
        getCardClass(isApplied, isDark)
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[8px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300">
            Combined
          </span>
          <h4
            className={classNames(
              'text-xs font-bold mt-1 truncate',
              isDark ? 'text-slate-100' : 'text-slate-800'
            )}
            title={profile.name}
          >
            {profile.name}
          </h4>
        </div>
        <span
          className={classNames(
            'text-[10px] font-mono font-bold px-2 py-1 rounded-lg border shrink-0',
            isDark
              ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
              : 'border-blue-200 bg-blue-50 text-blue-700'
          )}
        >
          avg ×{Number(expectedWeight.toFixed(2))}
        </span>
      </div>

      <div className="space-y-1 text-[10px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">Traffic</span>
          <span className={classNames('font-semibold truncate', isDark ? 'text-slate-200' : 'text-slate-700')}>
            {profile.trafficProfile.name}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">Weight</span>
          <span className={classNames('font-semibold truncate', isDark ? 'text-slate-200' : 'text-slate-700')}>
            {profile.weightProfile.name}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 font-mono">
          <span className="text-slate-500">Effective peak</span>
          <span className={isDark ? 'text-emerald-300' : 'text-emerald-600'}>
            {effectivePeak.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 pt-2 border-t border-slate-700/40">
        <button
          type="button"
          onClick={() => onApply(profile.name)}
          disabled={isSimulating}
          data-testid={`apply-combined-profile-${profile.name}`}
          className={classNames(
            'flex-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 border transition-colors disabled:opacity-50',
            getApplyButtonClass(isApplied, isDark)
          )}
        >
          {isApplied ? <Check size={12} /> : <Layers size={12} />}
          <span>{isApplied ? 'Applied' : 'Apply'}</span>
        </button>
        <button
          type="button"
          onClick={() => onEdit(profile.name)}
          disabled={isSimulating}
          title="Edit combined profile"
          aria-label={`Edit ${profile.name}`}
          className="p-1.5 rounded-lg border border-slate-700/60 text-slate-400 hover:text-blue-400 hover:border-blue-500/50 transition-colors disabled:opacity-50"
        >
          <Pencil size={12} />
        </button>
        <button
          type="button"
          onClick={() => void onDelete(profile.name)}
          disabled={isSimulating}
          title="Delete combined profile"
          aria-label={`Delete ${profile.name}`}
          className="p-1.5 rounded-lg border border-slate-700/60 text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
        >
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
};
