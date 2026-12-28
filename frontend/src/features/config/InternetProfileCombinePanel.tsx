import { Layers } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store/useFlowStore';
import { useCombinedProfileModal } from './useCombinedProfileModal';
import { CombinedProfileForm } from './CombinedProfileForm';
import { CombinedProfileCard } from './CombinedProfileCard';

interface InternetProfileCombinePanelProps {
  readonly isOpen: boolean;
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

/**
 * Combine tab content inside the Internet Connection Profile modal. Pairs a
 * traffic profile with a weight profile and saves reusable snapshots.
 */
export const InternetProfileCombinePanel = ({
  isOpen,
  selectedNode,
  performUpdate,
}: InternetProfileCombinePanelProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';
  const {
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
  } = useCombinedProfileModal(isOpen, selectedNode, performUpdate);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-slate-700/50">
        <Layers size={15} className="text-blue-500" />
        <span
          className={classNames(
            'text-[10px] font-bold uppercase tracking-wider',
            isDark ? 'text-slate-300' : 'text-slate-700'
          )}
        >
          Combine Traffic + Weight
        </span>
        <span className="text-[10px] text-slate-500">
          Save a reusable traffic and weight pairing
        </span>
      </div>

      {error && (
        <div
          data-testid="combined-profile-error"
          role="alert"
          className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-[10px] font-bold text-rose-400"
        >
          {error}
        </div>
      )}

      <CombinedProfileForm
        isDark={isDark}
        isSimulating={isSimulating}
        isSaving={isSaving}
        formName={formName}
        onFormNameChange={setFormName}
        trafficOptions={trafficOptions}
        weightOptions={weightOptions}
        selectedTrafficName={selectedTrafficName}
        onTrafficChange={setSelectedTrafficName}
        selectedWeightName={selectedWeightName}
        onWeightChange={setSelectedWeightName}
        editingSourceName={editingSourceName}
        nameError={nameError}
        expectedWeight={expectedWeight}
        peakTraffic={peakTraffic}
        effectivePeakTraffic={effectivePeakTraffic}
        onCancelEdit={handleCancelEdit}
        onSave={handleSaveAndApply}
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className={classNames('text-[10px] font-bold uppercase tracking-wider', isDark ? 'text-slate-300' : 'text-slate-700')}>
            Combined Profiles
          </h4>
          <span className="text-[10px] text-slate-500">
            {combinedProfiles.length} Saved
          </span>
        </div>

        {combinedProfiles.length === 0 ? (
          <p
            data-testid="combined-profile-empty"
            className={classNames(
              'px-3 py-6 text-center text-[11px] rounded-xl border border-dashed',
              isDark
                ? 'border-slate-800 text-slate-500 bg-slate-950/40'
                : 'border-slate-300 text-slate-500 bg-slate-50'
            )}
          >
            No combined profiles yet. Pick a traffic profile and a weight profile above, then save.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {combinedProfiles.map((profile) => (
              <CombinedProfileCard
                key={profile.name}
                profile={profile}
                isApplied={activeCombinedProfileName === profile.name}
                isDark={isDark}
                isSimulating={isSimulating}
                onApply={handleApplyCombined}
                onEdit={handleEditCombined}
                onDelete={handleDeleteCombined}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
