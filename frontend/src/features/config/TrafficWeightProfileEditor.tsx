import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import type { TrafficWeightEntry, TrafficWeightProfile } from '@/types';
import { classNames } from '@/lib/utils';
import { calculateExpectedTrafficWeight } from '@/domain/k8s/trafficWeight';
import { createTrafficWeightEntry } from './trafficWeightProfilePresets';

interface TrafficWeightProfileEditorProps {
  readonly draft: TrafficWeightProfile;
  readonly nameError?: string;
  readonly saveError?: string;
  readonly colorMode: string;
  readonly isSimulating: boolean;
  readonly isSaving: boolean;
  readonly onChange: (next: TrafficWeightProfile) => void;
  readonly onSave: () => Promise<boolean>;
  readonly onCancel: () => void;
}

interface EntryRowProps {
  readonly entry: TrafficWeightEntry;
  readonly index: number;
  readonly isDark: boolean;
  readonly disabled: boolean;
  readonly canRemove: boolean;
  readonly onChange: (index: number, patch: Partial<TrafficWeightEntry>) => void;
  readonly onRemove: (index: number) => void;
}

const inputClass = (isDark: boolean): string => classNames(
  'rounded border px-2 py-1.5 text-xs outline-none focus:border-blue-500',
  isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
);

const EntryRow = ({
  entry,
  index,
  isDark,
  disabled,
  canRemove,
  onChange,
  onRemove,
}: EntryRowProps) => (
  <div className="grid grid-cols-12 gap-2 items-center">
    <input
      type="text"
      value={entry.label}
      disabled={disabled}
      aria-label={`Request label ${index + 1}`}
      onChange={(event) => onChange(index, { label: event.target.value })}
      className={classNames(inputClass(isDark), 'col-span-5')}
    />
    <div className="col-span-3 flex items-center gap-1">
      <input
        type="number"
        min="0"
        max="100"
        step="1"
        value={Math.round(entry.probability * 100)}
        disabled={disabled}
        aria-label={`Probability percent ${index + 1}`}
        onChange={(event) => {
          const percent = Number(event.target.value);
          onChange(index, { probability: Number.isFinite(percent) ? Math.max(0, Math.min(1, percent / 100)) : 0 });
        }}
        className={classNames(inputClass(isDark), 'w-full font-mono')}
      />
      <span className="text-[10px] text-slate-500">%</span>
    </div>
    <div className="col-span-2 flex items-center gap-1">
      <span className="text-[10px] text-blue-500">×</span>
      <input
        type="number"
        min="0"
        step="0.5"
        value={entry.weight}
        disabled={disabled}
        aria-label={`Weight ${index + 1}`}
        onChange={(event) => {
          const weight = Number(event.target.value);
          onChange(index, { weight: Number.isFinite(weight) ? Math.max(0, weight) : 0 });
        }}
        className={classNames(inputClass(isDark), 'w-full font-mono')}
      />
    </div>
    <button
      type="button"
      onClick={() => onRemove(index)}
      disabled={disabled || !canRemove}
      aria-label={`Remove request ${index + 1}`}
      title="Remove request type"
      className="col-span-2 justify-self-end p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-30"
    >
      <Trash2 size={13} />
    </button>
  </div>
);

/**
 * Editor for a traffic weight profile draft: name, request entries and multipliers.
 */
export const TrafficWeightProfileEditor = ({
  draft,
  nameError,
  saveError,
  colorMode,
  isSimulating,
  isSaving,
  onChange,
  onSave,
  onCancel,
}: TrafficWeightProfileEditorProps) => {
  const isDark = colorMode === 'dark';
  const disabled = isSimulating || isSaving;
  const expectedWeight = calculateExpectedTrafficWeight(draft);
  const probabilitySum = draft.entries.reduce((sum, entry) => sum + entry.probability, 0);
  const canSave = !disabled && !nameError && draft.name.trim().length > 0 &&
    draft.entries.some((entry) => entry.probability > 0);

  const updateEntry = (index: number, patch: Partial<TrafficWeightEntry>) => {
    onChange({
      ...draft,
      entries: draft.entries.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...patch } : entry
      ),
    });
  };

  const removeEntry = (index: number) => {
    onChange({
      ...draft,
      entries: draft.entries.filter((_, entryIndex) => entryIndex !== index),
    });
  };

  const addEntry = () => {
    onChange({ ...draft, entries: [...draft.entries, createTrafficWeightEntry()] });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-700/50">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors disabled:opacity-50"
        >
          <ArrowLeft size={15} />
          <span>Back to Weight Profiles</span>
        </button>
        <div className="flex items-center gap-2 text-[10px] font-mono">
          <span className="text-slate-500">Raw probability sum: {Math.round(probabilitySum * 100)}%</span>
          <span className="px-2 py-1 rounded-lg border border-blue-500/40 bg-blue-500/10 text-blue-300 font-bold">
            expected ×{Number(expectedWeight.toFixed(2))}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500" htmlFor="traffic-weight-profile-name">
          Profile Name
        </label>
        <input
          id="traffic-weight-profile-name"
          type="text"
          value={draft.name}
          disabled={disabled}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          className={classNames(inputClass(isDark), 'w-full')}
        />
        {nameError && (
          <p data-testid="traffic-weight-name-error" role="alert" className="text-[10px] font-bold text-rose-400">
            {nameError}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="grid grid-cols-12 gap-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 px-1">
          <span className="col-span-5">Request Type</span>
          <span className="col-span-3">Probability</span>
          <span className="col-span-2">Weight</span>
          <span className="col-span-2" />
        </div>

        {draft.entries.map((entry, index) => (
          <EntryRow
            key={`${entry.id}-${index}`}
            entry={entry}
            index={index}
            isDark={isDark}
            disabled={disabled}
            canRemove={draft.entries.length > 1}
            onChange={updateEntry}
            onRemove={removeEntry}
          />
        ))}

        <button
          type="button"
          onClick={addEntry}
          disabled={disabled}
          data-testid="add-traffic-weight-entry-btn"
          className="w-full py-2 rounded-lg border border-dashed border-slate-700 text-[10px] font-bold text-slate-400 hover:text-blue-400 hover:border-blue-500/50 flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
        >
          <Plus size={12} />
          <span>Add Request Type</span>
        </button>
      </div>

      <p className="text-[10px] text-slate-500 leading-relaxed">
        Each simulation tick picks one connection type using these probabilities, then multiplies
        the Internet node&apos;s traffic volume by its weight before distribution through the
        load balancer. Probabilities are normalized automatically when they do not add up to 100%.
      </p>

      {saveError && (
        <p
          data-testid="traffic-weight-save-error"
          role="alert"
          className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-[10px] font-bold text-rose-400"
        >
          {saveError}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-700/50">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void onSave()}
          disabled={!canSave}
          data-testid="save-traffic-weight-profile-btn"
          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Save size={13} />
          <span>{isSaving ? 'Saving...' : 'Save & Apply'}</span>
        </button>
      </div>
    </div>
  );
};
