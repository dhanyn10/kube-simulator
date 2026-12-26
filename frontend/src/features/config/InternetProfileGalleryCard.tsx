import { memo } from 'react';
import { Check, Eye, Pause, Square, Trash2 } from 'lucide-react';
import { classNames, replaceWhitespaceWithDash } from '@/lib/utils';
import { ECOMMERCE_PROFILE, type InternetProfileItem } from './useInternetProfileModal';
import { MiniCurvePreview } from '@/features/ui/MiniCurvePreview';
import { getApplyButtonClass, getProfileCardBgClass } from './internetProfileModalStyles';

export interface InternetProfileGalleryCardProps {
  readonly profile: InternetProfileItem;
  readonly isApplied: boolean;
  readonly colorMode: string;
  readonly isDark: boolean;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly isRed: boolean;
  readonly isSimulating: boolean;
  readonly minVal: number;
  readonly maxVal: number;
  readonly onApplyProfile: (profileName: string) => void;
  readonly onOpenDetails: (profileName: string) => void;
  readonly onDeleteProfile: (name: string) => Promise<void>;
  readonly onPauseSimulation: () => void;
  readonly onStopSimulation: () => void;
}

const formatMetric = (value: number): string =>
  value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);

const GalleryCardActions = ({
  isApplied,
  isSimulating,
  isDark,
  colorMode,
  profileName,
  onApplyProfile,
  onOpenDetails,
  onPauseSimulation,
  onStopSimulation,
}: {
  readonly isApplied: boolean;
  readonly isSimulating: boolean;
  readonly isDark: boolean;
  readonly colorMode: string;
  readonly profileName: string;
  readonly onApplyProfile: (profileName: string) => void;
  readonly onOpenDetails: (profileName: string) => void;
  readonly onPauseSimulation: () => void;
  readonly onStopSimulation: () => void;
}) => (
  <div className={classNames('pt-2 flex items-center gap-2 border-t', isDark ? 'border-slate-800/40' : 'border-slate-200')}>
    <button
      type="button"
      onClick={() => onApplyProfile(profileName)}
      disabled={isSimulating}
      title={isSimulating ? 'Pause or stop the simulation to apply a profile' : undefined}
      className={classNames(
        'flex-1 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all border shadow-sm',
        getApplyButtonClass(isApplied, colorMode),
        isSimulating ? 'opacity-50 cursor-not-allowed' : ''
      )}
    >
      <Check size={13} />
      <span>Apply</span>
    </button>

    <div className="relative group flex-1">
      {isSimulating && (
        <div className={classNames(
          'absolute inset-0 z-20 rounded-lg backdrop-blur-xs flex items-center justify-center gap-1.5 p-1 border opacity-0 group-hover:opacity-100 transition-all duration-200',
          isDark ? 'bg-slate-950/90 border-amber-500/40' : 'bg-white/95 border-amber-400/60 shadow-md'
        )}>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onPauseSimulation();
            }}
            className="p-1 rounded bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/40 flex items-center justify-center transition-all"
            title="Pause simulation to view details"
          >
            <Pause size={12} fill="currentColor" />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onStopSimulation();
            }}
            className="p-1 rounded bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 border border-rose-500/40 flex items-center justify-center transition-all"
            title="Stop simulation to view details"
          >
            <Square size={12} fill="currentColor" />
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => onOpenDetails(profileName)}
        disabled={isSimulating}
        className={classNames(
          'w-full px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all border shadow-sm',
          isSimulating ? 'opacity-50 cursor-not-allowed' : '',
          colorMode === 'dark'
            ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
            : 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700'
        )}
      >
        <Eye size={13} />
        <span>Details</span>
      </button>
    </div>
  </div>
);

const InternetProfileGalleryCardInner = ({
  profile: p,
  isApplied,
  colorMode,
  isDark,
  currentHourIndex,
  currentMinuteIndex,
  isRed,
  isSimulating,
  minVal,
  maxVal,
  onApplyProfile,
  onOpenDetails,
  onDeleteProfile,
  onPauseSimulation,
  onStopSimulation,
}: InternetProfileGalleryCardProps) => {
  const isDefault = p.name === ECOMMERCE_PROFILE.name;

  return (
    <div
      className={classNames(
        'relative p-3.5 rounded-xl border transition-all flex flex-col justify-between select-none outline-none',
        getProfileCardBgClass(isApplied, colorMode)
      )}
    >
      {isApplied && (
        <div
          data-testid={`applied-badge-${replaceWhitespaceWithDash(p.name)}`}
          className="absolute top-2.5 right-2.5 z-10 p-1 rounded-full bg-blue-600 text-white shadow-md animate-in fade-in zoom-in duration-200"
          title="Applied Profile"
        >
          <Check size={12} strokeWidth={3} />
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1.5 pr-10">
          <span className={classNames(
            'text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded tracking-wider',
            isDefault
              ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
          )}>
            {isDefault ? 'Default' : 'Custom'}
          </span>

          {!isDefault && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void onDeleteProfile(p.name);
              }}
              disabled={isSimulating}
              title={isSimulating ? 'Pause or stop the simulation to delete a profile' : 'Delete Template'}
              className={classNames(
                'p-1 rounded text-rose-400 hover:bg-rose-500/20 transition-colors',
                isSimulating ? 'opacity-50 cursor-not-allowed' : ''
              )}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>

        <h4 className={classNames('text-xs font-bold line-clamp-1 mb-1', isDark ? 'text-slate-100' : 'text-slate-800')}>
          {p.name}
        </h4>

        <MiniCurvePreview
          profile={p}
          isApplied={isApplied}
          currentHourIndex={isApplied ? currentHourIndex : undefined}
          currentMinuteIndex={isApplied ? currentMinuteIndex : undefined}
          isRed={isRed}
        />
      </div>

      <div className={classNames('pt-2 my-1 border-t flex items-center justify-between text-[10px] font-mono font-semibold', isDark ? 'border-slate-800/60 text-slate-400' : 'border-slate-200 text-slate-600')}>
        <span>Min: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{formatMetric(minVal)}</strong></span>
        <span className="text-blue-500">Max: <strong className="text-blue-500">{formatMetric(maxVal)}</strong></span>
      </div>

      <GalleryCardActions
        isApplied={isApplied}
        isSimulating={isSimulating}
        isDark={isDark}
        colorMode={colorMode}
        profileName={p.name}
        onApplyProfile={onApplyProfile}
        onOpenDetails={onOpenDetails}
        onPauseSimulation={onPauseSimulation}
        onStopSimulation={onStopSimulation}
      />
    </div>
  );
};

export const InternetProfileGalleryCard = memo(InternetProfileGalleryCardInner);
