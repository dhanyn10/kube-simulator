import type React from 'react';
import { ArrowLeft, Check, Save, Shuffle, Sparkles } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { formatMinuteToHHMM, type InternetProfileItem } from '@/features/ui/kubechart';
import { InteractiveTrafficChart } from '@/features/ui/InteractiveTrafficChart';
import { getAutoSaveButtonClass } from './internetProfileModalStyles';

const AutoSaveButtonContent = ({ status }: { readonly status: 'idle' | 'saving' | 'saved' }) => {
  if (status === 'saving') {
    return (
      <>
        <div className="flex items-center gap-1" data-testid="horizontal-spinner">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce" />
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:150ms]" />
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:300ms]" />
        </div>
        <span>Saving...</span>
      </>
    );
  }
  if (status === 'saved') {
    return (
      <>
        <Check size={14} className="text-emerald-400" />
        <span>Auto Saved</span>
      </>
    );
  }
  return (
    <>
      <Save size={14} className="text-blue-400" />
      <span>Auto Save</span>
    </>
  );
};

interface DetailSimulationStatusProps {
  readonly isApplied: boolean;
  readonly isSimulating: boolean;
  readonly isPaused: boolean;
  readonly currentMinuteIndex?: number;
  readonly currentTraffic?: number;
}

const DetailSimulationStatus = ({
  isApplied,
  isSimulating,
  isPaused,
  currentMinuteIndex,
  currentTraffic,
}: DetailSimulationStatusProps) => {
  let label = 'Simulation idle';
  let tone = 'border-slate-700/60 bg-slate-800/60 text-slate-400';
  if (!isApplied) {
    label = 'Not applied to simulation';
    tone = 'border-slate-700/60 bg-slate-800/60 text-slate-400';
  } else if (isPaused && !isSimulating) {
    label = `Simulation paused · ${formatMinuteToHHMM(currentMinuteIndex ?? 0)}`;
    tone = 'border-amber-500/40 bg-amber-500/10 text-amber-300';
  } else if (isSimulating) {
    label = `Simulation live · ${formatMinuteToHHMM(currentMinuteIndex ?? 0)}`;
    tone = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
  }
  const hasActual = isApplied && (isSimulating || isPaused) &&
    typeof currentTraffic === 'number' && Number.isFinite(currentTraffic);

  return (
    <span
      data-testid="detail-simulation-status"
      data-status={!isApplied ? 'not-applied' : isPaused ? 'paused' : isSimulating ? 'live' : 'idle'}
      className={classNames(
        'inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-mono font-bold',
        tone
      )}
    >
      <span>{label}</span>
      {hasActual && (
        <span data-testid="detail-actual-traffic">
          · Actual: {Math.round(currentTraffic).toLocaleString()} req/min
        </span>
      )}
    </span>
  );
};

interface InternetProfileDetailsViewProps {
  readonly detailProfile: InternetProfileItem;
  readonly isApplied: boolean;
  readonly autoSaveStatus: 'idle' | 'saving' | 'saved';
  readonly colorMode: string;
  readonly currentHourIndex?: number;
  readonly currentMinuteIndex?: number;
  readonly currentTraffic?: number;
  readonly isSimulating: boolean;
  readonly isPaused: boolean;
  readonly isRed: boolean;
  readonly onBack: () => void;
  readonly onManualAutoSave: () => void;
  readonly onSaveAndApply: () => void | Promise<void>;
  readonly onUpdatePoint: (hour: string, newValue: number) => void;
  readonly onUpdateProfile: (newProfileObj: InternetProfileItem) => void;
  readonly onUpdateName: (newName: string) => void;
}

export const InternetProfileDetailsView = ({
  detailProfile,
  isApplied,
  autoSaveStatus,
  colorMode,
  currentHourIndex,
  currentMinuteIndex,
  currentTraffic,
  isSimulating,
  isPaused,
  isRed,
  onBack,
  onManualAutoSave,
  onSaveAndApply,
  onUpdatePoint,
  onUpdateProfile,
  onUpdateName,
}: InternetProfileDetailsViewProps) => (
  <div className="space-y-4 animate-in fade-in duration-200">
    <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
      >
        <ArrowLeft size={16} />
        <span>Back to Profiles Gallery</span>
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <DetailSimulationStatus
          isApplied={isApplied}
          isSimulating={isSimulating}
          isPaused={isPaused}
          currentMinuteIndex={currentMinuteIndex}
          currentTraffic={currentTraffic}
        />
        {/* Auto Save Button with 3-icon horizontal spinner indicator */}
        <button
          type="button"
          data-testid="auto-save-btn"
          onClick={onManualAutoSave}
          disabled={isSimulating}
          className={classNames(
            "px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 border shadow-sm transition-all",
            getAutoSaveButtonClass(autoSaveStatus, colorMode),
            isSimulating ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
          )}
          title={isSimulating
            ? 'Pause or stop the simulation to save changes'
            : 'Click to manually save immediately (Auto saves 3s after edits)'}
        >
          <AutoSaveButtonContent status={autoSaveStatus} />
        </button>

        <button
          type="button"
          onClick={() => void onSaveAndApply()}
          disabled={isSimulating}
          title={isSimulating ? 'Pause or stop the simulation to apply this profile' : undefined}
          className={classNames(
            "px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border shadow-sm transition-all",
            isApplied
              ? "border-blue-500 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20"
              : "bg-blue-600 hover:bg-blue-500 text-white border-transparent",
            isSimulating ? "opacity-50 cursor-not-allowed" : ""
          )}
        >
          <Check size={14} />
          <span>{isApplied ? 'Applied' : 'Save & Apply Profile'}</span>
        </button>
      </div>
    </div>

    <InteractiveTrafficChart
      profile={detailProfile}
      colorMode={colorMode}
      isApplied={isApplied}
      currentHourIndex={currentHourIndex}
      currentMinuteIndex={currentMinuteIndex}
      currentTraffic={currentTraffic}
      isRed={isRed}
      onUpdatePoint={onUpdatePoint}
      onUpdateProfile={onUpdateProfile}
      onUpdateName={onUpdateName}
    />
  </div>
);

interface InternetProfileCustomViewProps {
  readonly newProfileName: string;
  readonly customHourlyValues: Record<string, number>;
  readonly colorMode: string;
  readonly currentHourIndex?: number;
  readonly isRed: boolean;
  readonly isSimulating: boolean;
  readonly onBack: () => void;
  readonly onRandomize: () => void;
  readonly onSave: () => void | Promise<void>;
  readonly onUpdatePoint: (hour: string, newValue: number) => void;
  readonly onSetCustomHourlyValues: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  readonly onSetNewProfileName: React.Dispatch<React.SetStateAction<string>>;
}

export const InternetProfileCustomView = ({
  newProfileName,
  customHourlyValues,
  colorMode,
  currentHourIndex,
  isRed,
  isSimulating,
  onBack,
  onRandomize,
  onSave,
  onUpdatePoint,
  onSetCustomHourlyValues,
  onSetNewProfileName,
}: InternetProfileCustomViewProps) => (
  <div className="space-y-4 animate-in fade-in duration-200">
    <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
      >
        <ArrowLeft size={16} />
        <span>Cancel Custom Creation</span>
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRandomize}
          disabled={isSimulating}
          className={classNames(
            "px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-700 bg-slate-800 hover:bg-slate-700 text-blue-400 transition-all shadow-sm",
            isSimulating ? "opacity-50 cursor-not-allowed" : ""
          )}
          title={isSimulating ? 'Pause or stop the simulation to randomize values' : 'Randomize daily traffic values'}
        >
          <Shuffle size={14} />
          <span>Randomize Graph</span>
        </button>

        <button
          type="button"
          onClick={() => void onSave()}
          disabled={isSimulating || !newProfileName.trim()}
          title={isSimulating ? 'Pause or stop the simulation to apply this custom profile' : undefined}
          className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          <Sparkles size={14} />
          <span>Save & Apply Custom Profile</span>
        </button>
      </div>
    </div>

    {/* Graphical Chart for Custom Profile */}
    <InteractiveTrafficChart
      profile={{
        name: newProfileName,
        hourly: customHourlyValues
      }}
      colorMode={colorMode}
      isApplied={false}
      currentHourIndex={currentHourIndex}
      isRed={isRed}
      onUpdatePoint={onUpdatePoint}
      onUpdateProfile={(updated) => onSetCustomHourlyValues(updated.hourly)}
      onUpdateName={onSetNewProfileName}
    />
  </div>
);
