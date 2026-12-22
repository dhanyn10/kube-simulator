import { useMemo } from 'react';
import { Plus, Trash2, Check, LayoutGrid, Eye, Pause, Square } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { ECOMMERCE_PROFILE, type InternetProfileItem } from './useInternetProfileModal';
import { MiniCurvePreview } from '@/features/ui/MiniCurvePreview';
import { getApplyButtonClass, getProfileCardBgClass } from './internetProfileModalStyles';
import { getProfileValueRange } from './internetConfigHelpers';

interface InternetProfileGalleryProps {
  readonly profiles: InternetProfileItem[];
  readonly activeProfileName: string;
  readonly colorMode: string;
  readonly isDark: boolean;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly isRed: boolean;
  readonly isSimulating: boolean;
  readonly onApplyProfile: (profileName: string) => void;
  readonly onOpenDetails: (profileName: string) => void;
  readonly onDeleteProfile: (name: string) => Promise<void>;
  readonly onStartCustomProfile: () => void;
  readonly onPauseSimulation: () => void;
  readonly onStopSimulation: () => void;
}

export const InternetProfileGallery = ({
  profiles,
  activeProfileName,
  colorMode,
  isDark,
  currentHourIndex,
  currentMinuteIndex,
  isRed,
  isSimulating,
  onApplyProfile,
  onOpenDetails,
  onDeleteProfile,
  onStartCustomProfile,
  onPauseSimulation,
  onStopSimulation,
}: InternetProfileGalleryProps) => {
  const profileRanges = useMemo(() => {
    const ranges = new Map<string, { min: number; max: number }>();
    for (const profile of profiles) {
      ranges.set(profile.name, getProfileValueRange(profile));
    }
    return ranges;
  }, [profiles]);

  return (
  <>
    {/* Gallery Header */}
    <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
      <div className="flex items-center gap-2">
        <LayoutGrid size={16} className="text-blue-500" />
        <h3 className={classNames("text-eyebrow", isDark ? "text-slate-300" : "text-slate-700")}>
          Select Connection Simulation Profile
        </h3>
      </div>
      <span className="text-[11px] font-medium text-slate-400">
        {profiles.length} Available Profile{profiles.length > 1 ? 's' : ''}
      </span>
    </div>

    {/* MS Word-style Template Gallery Grid */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {profiles.map((p) => {
        const isApplied = p.name === activeProfileName;
        const range = profileRanges.get(p.name) ?? { min: 0, max: 0 };
        const minVal = range.min;
        const maxVal = range.max;

        return (
          <div
            key={p.name}
            className={classNames(
              "relative p-3.5 rounded-xl border transition-all flex flex-col justify-between select-none outline-none",
              getProfileCardBgClass(isApplied, colorMode)
            )}
          >
            {/* Top Right Checkmark Badge (Only icon, no text label) */}
            {isApplied && (
              <div
                data-testid={`applied-badge-${p.name.replaceAll(/\s+/g, '-')}`}
                className="absolute top-2.5 right-2.5 z-10 p-1 rounded-full bg-blue-600 text-white shadow-md animate-in fade-in zoom-in duration-200"
                title="Applied Profile"
              >
                <Check size={12} strokeWidth={3} />
              </div>
            )}

            <div>
              {/* Top Header Row */}
              <div className="flex items-center justify-between mb-1.5 pr-10">
                <span className={classNames(
                  "text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded tracking-wider",
                  p.name === ECOMMERCE_PROFILE.name
                    ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                    : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                )}>
                  {p.name === ECOMMERCE_PROFILE.name ? 'Default' : 'Custom'}
                </span>

                {p.name !== ECOMMERCE_PROFILE.name && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteProfile(p.name);
                    }}
                    className="p-1 rounded text-rose-400 hover:bg-rose-500/20 transition-colors"
                    title="Delete Template"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>

              {/* Template Title */}
              <h4 className={classNames("text-xs font-bold line-clamp-1 mb-1", isDark ? "text-slate-100" : "text-slate-800")}>
                {p.name}
              </h4>

              {/* Curve Preview */}
              <MiniCurvePreview
                profile={p}
                isApplied={isApplied}
                currentHourIndex={isApplied ? currentHourIndex : undefined}
                currentMinuteIndex={isApplied ? currentMinuteIndex : undefined}
                isRed={isRed}
              />
            </div>

            {/* Metrics Summary */}
            <div className={classNames("pt-2 my-1 border-t flex items-center justify-between text-[10px] font-mono font-semibold", isDark ? "border-slate-800/60 text-slate-400" : "border-slate-200 text-slate-600")}>
              <span>Min: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{minVal >= 1000 ? `${(minVal / 1000).toFixed(1)}k` : minVal}</strong></span>
              <span className="text-blue-500">Max: <strong className="text-blue-500">{maxVal >= 1000 ? `${(maxVal / 1000).toFixed(1)}k` : maxVal}</strong></span>
            </div>

            {/* Action Buttons: Apply & Details (Both typical outline buttons) */}
            <div className={classNames("pt-2 flex items-center gap-2 border-t", isDark ? "border-slate-800/40" : "border-slate-200")}>
              <button
                type="button"
                onClick={() => onApplyProfile(p.name)}
                className={classNames(
                  "flex-1 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all border shadow-sm",
                  getApplyButtonClass(isApplied, colorMode)
                )}
              >
                <Check size={13} />
                <span>Apply</span>
              </button>

              <div className="relative group flex-1">
                {isSimulating && (
                  <div className={classNames(
                    "absolute inset-0 z-20 rounded-lg backdrop-blur-xs flex items-center justify-center gap-1.5 p-1 border opacity-0 group-hover:opacity-100 transition-all duration-200",
                    isDark ? "bg-slate-950/90 border-amber-500/40" : "bg-white/95 border-amber-400/60 shadow-md"
                  )}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPauseSimulation();
                      }}
                      className="p-1 rounded bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/40 flex items-center justify-center transition-all"
                      title="Pause simulation to view details"
                    >
                      <Pause size={12} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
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
                  onClick={() => onOpenDetails(p.name)}
                  disabled={isSimulating}
                  className={classNames(
                    "w-full px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all border shadow-sm",
                    isSimulating ? "opacity-50 cursor-not-allowed" : "",
                    colorMode === 'dark'
                      ? "border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200"
                      : "border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700"
                  )}
                >
                  <Eye size={13} />
                  <span>Details</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {/* Add Custom Profile Template Card */}
      <div className="relative group min-h-[160px] w-full">
        {isSimulating && (
          <div className={classNames(
            "absolute inset-0 z-20 rounded-xl backdrop-blur-xs flex flex-col items-center justify-center p-3 text-center gap-2.5 opacity-0 group-hover:opacity-100 transition-all duration-200 border",
            isDark ? "bg-slate-950/85 border-amber-500/30" : "bg-white/95 border-amber-400/60 shadow-lg"
          )}>
            <span className={classNames("text-[11px] font-bold", isDark ? "text-amber-400" : "text-amber-600")}>
              Pause or Stop simulation to add custom profile
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPauseSimulation();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/40 flex items-center gap-1.5 transition-all"
              >
                <Pause size={12} fill="currentColor" />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStopSimulation();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 border border-rose-500/40 flex items-center gap-1.5 transition-all"
              >
                <Square size={12} fill="currentColor" />
                <span>Stop</span>
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onStartCustomProfile}
          className={classNames(
            "p-4 rounded-xl border border-dashed transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-2 select-none min-h-[160px] h-full outline-none focus:ring-2 focus:ring-blue-500/50 w-full",
            colorMode === 'dark' ? "border-slate-800 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-900/40 text-slate-400 hover:text-slate-200" : "border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100 text-slate-500 hover:text-slate-700"
          )}
        >
          <div className="p-2.5 rounded-full bg-blue-600/20 text-blue-400">
            <Plus size={20} />
          </div>
          <span className="text-xs font-bold">Add Custom Profile</span>
          <span className="text-[10px] text-slate-500">Create new randomized weekly connection schedule</span>
        </button>
      </div>
    </div>
  </>
  );
};
