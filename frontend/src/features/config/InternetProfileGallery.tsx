import { useCallback, useMemo, useRef } from 'react';
import { Plus, LayoutGrid, Pause, Square } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { InternetProfileItem } from './useInternetProfileModal';
import { getProfileValueRange } from './internetConfigHelpers';
import { InternetProfileGalleryCard } from './InternetProfileGalleryCard';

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
  const callbacksRef = useRef({
    onApplyProfile,
    onOpenDetails,
    onDeleteProfile,
    onPauseSimulation,
    onStopSimulation,
  });
  callbacksRef.current = {
    onApplyProfile,
    onOpenDetails,
    onDeleteProfile,
    onPauseSimulation,
    onStopSimulation,
  };

  const handleApplyProfile = useCallback((profileName: string) => {
    callbacksRef.current.onApplyProfile(profileName);
  }, []);
  const handleOpenDetails = useCallback((profileName: string) => {
    callbacksRef.current.onOpenDetails(profileName);
  }, []);
  const handleDeleteProfile = useCallback((name: string) => callbacksRef.current.onDeleteProfile(name), []);
  const handlePauseSimulation = useCallback(() => callbacksRef.current.onPauseSimulation(), []);
  const handleStopSimulation = useCallback(() => callbacksRef.current.onStopSimulation(), []);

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

        return (
          <InternetProfileGalleryCard
            key={p.name}
            profile={p}
            isApplied={isApplied}
            colorMode={colorMode}
            isDark={isDark}
            currentHourIndex={isApplied ? currentHourIndex : undefined}
            currentMinuteIndex={isApplied ? currentMinuteIndex : undefined}
            isRed={isRed}
            isSimulating={isSimulating}
            minVal={range.min}
            maxVal={range.max}
            onApplyProfile={handleApplyProfile}
            onOpenDetails={handleOpenDetails}
            onDeleteProfile={handleDeleteProfile}
            onPauseSimulation={handlePauseSimulation}
            onStopSimulation={handleStopSimulation}
          />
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
                onClick={(event) => {
                  event.stopPropagation();
                  onPauseSimulation();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/40 flex items-center gap-1.5 transition-all"
              >
                <Pause size={12} fill="currentColor" />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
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
          disabled={isSimulating}
          title={isSimulating ? 'Pause or stop the simulation to add a custom profile' : undefined}
          className={classNames(
            "p-4 rounded-xl border border-dashed transition-all flex flex-col items-center justify-center text-center gap-2 select-none min-h-[160px] h-full outline-none focus:ring-2 focus:ring-blue-500/50 w-full",
            isSimulating ? "opacity-60 cursor-not-allowed" : "cursor-pointer",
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
