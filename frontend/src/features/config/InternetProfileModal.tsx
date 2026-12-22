import React from 'react';
import { Globe, Plus, Trash2, Check, Sparkles, LayoutGrid, ArrowLeft, Eye, Shuffle, Pause, Square, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from '@/features/modals/Modal';
import {
  useInternetProfileModal,
  ECOMMERCE_PROFILE
} from './useInternetProfileModal';
import { HOURS_OF_DAY } from '@/features/ui/kubechart';
import { isInternetConnectionRed } from './internetConfigHelpers';
import { useFlowStore } from '@/store/useFlowStore';
import { MiniCurvePreview } from '@/features/ui/MiniCurvePreview';
import { InteractiveTrafficChart } from '@/features/ui/InteractiveTrafficChart';

interface InternetProfileModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

/**
 * Calculates card container background styling classes based on profile application status and color mode.
 */
const getProfileCardBgClass = (isApplied: boolean, colorMode: string): string => {
  if (isApplied) {
    return colorMode === 'dark'
      ? 'bg-slate-900 border-blue-500 shadow-md shadow-blue-500/20 ring-1 ring-blue-500'
      : 'bg-blue-50/70 border-blue-500 shadow-md ring-1 ring-blue-500';
  }
  return colorMode === 'dark'
    ? 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-900/50'
    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50';
};

/**
 * Calculates Apply button styling classes based on profile application status and color mode.
 */
const getApplyButtonClass = (isApplied: boolean, colorMode: string): string => {
  if (isApplied) {
    return 'border-blue-500 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20';
  }
  return colorMode === 'dark'
    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
    : 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700';
};

/**
 * Calculates Auto Save button styling classes based on save status and color mode.
 */
const getAutoSaveButtonClass = (status: 'idle' | 'saving' | 'saved', colorMode: string): string => {
  if (status === 'saving') {
    return 'border-blue-500/50 bg-blue-500/10 text-blue-400';
  }
  if (status === 'saved') {
    return 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400';
  }
  if (colorMode === 'dark') {
    return 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200';
  }
  return 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700';
};

/**
 * Modal for selecting/editing internet connection profiles for the Internet card
 * ("Explore More" for profile templates).
 *
 * @param props - `InternetProfileModalProps` (isOpen, onClose, selectedNode, performUpdate).
 * @returns Modal JSX.
 */
export const InternetProfileModal: React.FC<InternetProfileModalProps> = ({
  isOpen,
  onClose,
  selectedNode,
  performUpdate
}) => {
  const cardName = selectedNode?.data?.label || 'Internet';

  const currentHourIndex = selectedNode?.data?.currentHourIndex;
  const currentMinuteIndex = selectedNode?.data?.currentMinuteIndex;

  const edges = useFlowStore((state) => state.edges);
  const nodes = useFlowStore((state) => state.nodes);
  const activeSimulationEdges = useFlowStore((state) => state.activeSimulationEdges);
  const isSimulating = useFlowStore((state) => state.isSimulating);
  const pauseSimulation = useFlowStore((state) => state.pauseSimulation);
  const stopSimulation = useFlowStore((state) => state.stopSimulation);

  const isRed = isInternetConnectionRed(selectedNode?.id ?? '', edges, nodes, activeSimulationEdges);

  const {
    colorMode,
    profiles,
    activeProfileName,
    viewMode,
    setViewMode,
    detailProfile,
    handleApplyProfile,
    handleOpenDetails,
    handleUpdateDetailPoint,
    handleSetDetailProfileObj,
    handleUpdateDetailName,
    handleSaveAndApplyDetailProfile,
    handleSaveCustomProfile,
    handleDeleteProfile,
    newProfileName,
    setNewProfileName,
    customHourlyValues,
    setCustomHourlyValues,
    handleStartCustomProfile,
    handleRandomizeCustomValues,
    handleUpdateCustomPoint,
    autoSaveStatus,
    handleManualAutoSave
  } = useInternetProfileModal(isOpen, selectedNode, performUpdate, onClose);

  const isDark = colorMode === 'dark';

  let autoSaveButtonContent: React.ReactNode;
  if (autoSaveStatus === 'saving') {
    autoSaveButtonContent = (
      <>
        <div className="flex items-center gap-1" data-testid="horizontal-spinner">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce" />
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:150ms]" />
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:300ms]" />
        </div>
        <span>Saving...</span>
      </>
    );
  } else if (autoSaveStatus === 'saved') {
    autoSaveButtonContent = (
      <>
        <Check size={14} className="text-emerald-400" />
        <span>Auto Saved</span>
      </>
    );
  } else {
    autoSaveButtonContent = (
      <>
        <Save size={14} className="text-blue-400" />
        <span>Auto Save</span>
      </>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={cardName}
      subtitle="24-Hour Connection Simulation Profile Templates (00:00 - 23:00)"
      icon={Globe}
      iconColorClass="text-blue-500"
      widthClass="w-full max-w-4xl"
      maxHeightClass="max-h-[85vh] h-[75vh]"
    >
      <div className="space-y-5">
        {viewMode === 'grid' && (
          <>
            {/* Gallery Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
              <div className="flex items-center gap-2">
                <LayoutGrid size={16} className="text-blue-500" />
                <h3 className={cn("text-eyebrow", isDark ? "text-slate-300" : "text-slate-700")}>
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
                const values = HOURS_OF_DAY.map((h) => p.hourly?.[h] ?? 0);
                const minVal = Math.min(...values);
                const maxVal = Math.max(...values);

                return (
                  <div
                    key={p.name}
                    className={cn(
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
                        <span className={cn(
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
                              void handleDeleteProfile(p.name);
                            }}
                            className="p-1 rounded text-rose-400 hover:bg-rose-500/20 transition-colors"
                            title="Delete Template"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>

                      {/* Template Title */}
                      <h4 className={cn("text-xs font-bold line-clamp-1 mb-1", isDark ? "text-slate-100" : "text-slate-800")}>
                        {p.name}
                      </h4>

                      {/* Curve Preview */}
                      <MiniCurvePreview
                        profile={p}
                        isApplied={isApplied}
                        currentHourIndex={currentHourIndex}
                        currentMinuteIndex={currentMinuteIndex}
                        isRed={isRed}
                      />
                    </div>

                    {/* Metrics Summary */}
                    <div className={cn("pt-2 my-1 border-t flex items-center justify-between text-[10px] font-mono font-semibold", isDark ? "border-slate-800/60 text-slate-400" : "border-slate-200 text-slate-600")}>
                      <span>Min: <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{minVal >= 1000 ? `${(minVal / 1000).toFixed(1)}k` : minVal}</strong></span>
                      <span className="text-blue-500">Max: <strong className="text-blue-500">{maxVal >= 1000 ? `${(maxVal / 1000).toFixed(1)}k` : maxVal}</strong></span>
                    </div>

                    {/* Action Buttons: Apply & Details (Both typical outline buttons) */}
                    <div className={cn("pt-2 flex items-center gap-2 border-t", isDark ? "border-slate-800/40" : "border-slate-200")}>
                      <button
                        type="button"
                        onClick={() => handleApplyProfile(p.name)}
                        className={cn(
                          "flex-1 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all border shadow-sm",
                          getApplyButtonClass(isApplied, colorMode)
                        )}
                      >
                        <Check size={13} />
                        <span>Apply</span>
                      </button>

                      <div className="relative group flex-1">
                        {isSimulating && (
                          <div className={cn(
                            "absolute inset-0 z-20 rounded-lg backdrop-blur-xs flex items-center justify-center gap-1.5 p-1 border opacity-0 group-hover:opacity-100 transition-all duration-200",
                            isDark ? "bg-slate-950/90 border-amber-500/40" : "bg-white/95 border-amber-400/60 shadow-md"
                          )}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                pauseSimulation();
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
                                stopSimulation();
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
                          onClick={() => handleOpenDetails(p.name)}
                          disabled={isSimulating}
                          className={cn(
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
                  <div className={cn(
                    "absolute inset-0 z-20 rounded-xl backdrop-blur-xs flex flex-col items-center justify-center p-3 text-center gap-2.5 opacity-0 group-hover:opacity-100 transition-all duration-200 border",
                    isDark ? "bg-slate-950/85 border-amber-500/30" : "bg-white/95 border-amber-400/60 shadow-lg"
                  )}>
                    <span className={cn("text-[11px] font-bold", isDark ? "text-amber-400" : "text-amber-600")}>
                      Pause or Stop simulation to add custom profile
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          pauseSimulation();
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
                          stopSimulation();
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
                  onClick={handleStartCustomProfile}
                  className={cn(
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
        )}

        {/* Detailed Full Profile View */}
        {viewMode === 'details' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
              >
                <ArrowLeft size={16} />
                <span>Back to Profiles Gallery</span>
              </button>
              <div className="flex items-center gap-2">
                {/* Auto Save Button with 3-icon horizontal spinner indicator */}
                <button
                  type="button"
                  data-testid="auto-save-btn"
                  onClick={handleManualAutoSave}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 border shadow-sm transition-all cursor-pointer",
                    getAutoSaveButtonClass(autoSaveStatus, colorMode)
                  )}
                  title="Click to manually save immediately (Auto saves 3s after edits)"
                >
                  {autoSaveButtonContent}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveAndApplyDetailProfile()}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border shadow-sm transition-all",
                    detailProfile.name === activeProfileName
                      ? "border-blue-500 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20"
                      : "bg-blue-600 hover:bg-blue-500 text-white border-transparent"
                  )}
                >
                  <Check size={14} />
                  <span>{detailProfile.name === activeProfileName ? 'Applied' : 'Save & Apply Profile'}</span>
                </button>
              </div>
            </div>

            <InteractiveTrafficChart
              profile={detailProfile}
              colorMode={colorMode}
              isApplied={detailProfile.name === activeProfileName}
              currentHourIndex={currentHourIndex}
              currentMinuteIndex={currentMinuteIndex}
              isRed={isRed}
              onUpdatePoint={handleUpdateDetailPoint}
              onUpdateProfile={handleSetDetailProfileObj}
              onUpdateName={handleUpdateDetailName}
            />
          </div>
        )}

        {/* Custom Graphical Profile Creation Screen */}
        {viewMode === 'custom' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
              >
                <ArrowLeft size={16} />
                <span>Cancel Custom Creation</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRandomizeCustomValues}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-700 bg-slate-800 hover:bg-slate-700 text-blue-400 transition-all shadow-sm"
                  title="Randomize daily traffic values"
                >
                  <Shuffle size={14} />
                  <span>Randomize Graph</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveCustomProfile()}
                  disabled={!newProfileName.trim()}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white shadow-sm disabled:opacity-50 transition-all"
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
              onUpdatePoint={handleUpdateCustomPoint}
              onUpdateProfile={(updated) => setCustomHourlyValues(updated.hourly)}
              onUpdateName={setNewProfileName}
            />
          </div>
        )}
      </div>
    </Modal>
  );
};
