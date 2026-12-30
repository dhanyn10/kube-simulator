import { classNames } from '@/lib/utils';
import { Save, Sparkles } from 'lucide-react';

interface ProfileOption {
  readonly value: string;
  readonly label: string;
}

interface CombinedProfileFormProps {
  readonly isDark: boolean;
  readonly isSimulating: boolean;
  readonly isSaving: boolean;
  readonly formName: string;
  readonly onFormNameChange: (value: string) => void;
  readonly trafficOptions: readonly ProfileOption[];
  readonly weightOptions: readonly ProfileOption[];
  readonly selectedTrafficName: string;
  readonly onTrafficChange: (value: string) => void;
  readonly selectedWeightName: string;
  readonly onWeightChange: (value: string) => void;
  readonly editingSourceName: string | null;
  readonly nameError: string;
  readonly expectedWeight: number;
  readonly peakTraffic: number;
  readonly effectivePeakTraffic: number;
  readonly onCancelEdit: () => void;
  readonly onSave: () => Promise<boolean>;
}

/** Returns shared form-field styling for the active color mode. */
const fieldClass = (isDark: boolean): string =>
  classNames(
    'w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50',
    isDark
      ? 'bg-slate-950 border-slate-700 text-slate-200'
      : 'bg-white border-slate-300 text-slate-700'
  );

/**
 * Form for naming and pairing a traffic profile with a weight profile.
 */
export const CombinedProfileForm = ({
  isDark,
  isSimulating,
  isSaving,
  formName,
  onFormNameChange,
  trafficOptions,
  weightOptions,
  selectedTrafficName,
  onTrafficChange,
  selectedWeightName,
  onWeightChange,
  editingSourceName,
  nameError,
  expectedWeight,
  peakTraffic,
  effectivePeakTraffic,
  onCancelEdit,
  onSave,
}: CombinedProfileFormProps) => {
  const disabled = isSimulating || isSaving;
  const canSave =
    !disabled &&
    !nameError &&
    formName.trim().length > 0 &&
    Boolean(selectedTrafficName) &&
    Boolean(selectedWeightName);

  let saveLabel = 'Save & Apply Combined';
  if (isSaving) {
    saveLabel = 'Saving...';
  } else if (editingSourceName) {
    saveLabel = 'Save Changes & Apply';
  }

  return (
    <div
      data-testid="combined-profile-form"
      className={classNames(
        'space-y-3 p-3 rounded-xl border',
        isDark ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50 border-slate-200'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-blue-500" />
          <h4 className={classNames('text-xs font-bold', isDark ? 'text-slate-100' : 'text-slate-800')}>
            {editingSourceName ? 'Edit Combined Profile' : 'Create Combined Profile'}
          </h4>
        </div>
        {editingSourceName && (
          <button
            type="button"
            onClick={onCancelEdit}
            disabled={isSaving}
            data-testid="cancel-edit-combined-profile-btn"
            className="text-[10px] font-bold text-blue-400 hover:text-blue-300 disabled:opacity-50"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="space-y-1">
          <label
            htmlFor="combined-profile-name"
            className="text-[10px] font-bold uppercase tracking-wider text-slate-500"
          >
            Profile Name
          </label>
          <input
            id="combined-profile-name"
            data-testid="combined-profile-name-input"
            type="text"
            value={formName}
            disabled={disabled}
            placeholder="e.g. Night Upload"
            onChange={(event) => onFormNameChange(event.target.value)}
            className={fieldClass(isDark)}
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="combined-traffic-profile"
            className="text-[10px] font-bold uppercase tracking-wider text-slate-500"
          >
            Traffic Profile
          </label>
          <select
            id="combined-traffic-profile"
            data-testid="combined-traffic-select"
            value={selectedTrafficName}
            disabled={disabled}
            onChange={(event) => onTrafficChange(event.target.value)}
            className={fieldClass(isDark)}
          >
            {trafficOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label
            htmlFor="combined-weight-profile"
            className="text-[10px] font-bold uppercase tracking-wider text-slate-500"
          >
            Weight Profile
          </label>
          <select
            id="combined-weight-profile"
            data-testid="combined-weight-select"
            value={selectedWeightName}
            disabled={disabled}
            onChange={(event) => onWeightChange(event.target.value)}
            className={fieldClass(isDark)}
          >
            {weightOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {nameError && (
        <p data-testid="combined-profile-name-error" role="alert" className="text-[10px] font-bold text-rose-400">
          {nameError}
        </p>
      )}

      <div
        data-testid="combined-profile-preview"
        className={classNames(
          'flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 rounded-lg border text-[10px]',
          isDark
            ? 'bg-slate-950/60 border-slate-800 text-slate-300'
            : 'bg-white border-slate-200 text-slate-600'
        )}
      >
        <span>
          Peak traffic <strong className="font-mono text-blue-400">{peakTraffic.toLocaleString()}</strong>
        </span>
        <span>
          Avg weight <strong className="font-mono text-blue-400">×{Number(expectedWeight.toFixed(2))}</strong>
        </span>
        <span>
          Effective peak <strong className="font-mono text-emerald-400">{effectivePeakTraffic.toLocaleString()}</strong>
        </span>
        <span className="text-slate-500">Snapshots are frozen when saved.</span>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void onSave()}
          disabled={!canSave}
          data-testid="save-combined-profile-btn"
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Save size={13} />
          <span>{saveLabel}</span>
        </button>
      </div>
    </div>
  );
};
