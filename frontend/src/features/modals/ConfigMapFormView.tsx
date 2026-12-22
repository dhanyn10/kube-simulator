import React from 'react';
import { Plus, ArrowLeft } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { K8sConfigMapItem } from '@/types';
import type { ComponentOption } from '@/features/ui/formTypes';
import { ConfigMapComponentSection } from './ConfigMapComponentSection';
import { ConfigMapImportDataDropdown } from './ConfigMapImportDataDropdown';
import { ConfigMapRowItem } from './ConfigMapRowItem';
import { ConfigMapAutocompletePortal } from './ConfigMapAutocompletePortal';
import type { ConfigRow } from './configMapModalHelpers';
import type { ActiveDropdownState, DropdownPosition } from './useAutocompletePortal';

export interface ConfigMapFormViewProps {
  readonly isDark: boolean;
  readonly onBackToList: () => void;
  readonly attachedComponents: readonly ComponentOption[];
  readonly availableComponents: readonly ComponentOption[];
  readonly onRemoveComponent: (componentId: string) => void;
  readonly onAttachComponent: (component: ComponentOption) => void;
  readonly hasExistingItem: boolean;
  readonly activeItem: K8sConfigMapItem | null;
  readonly initialConfigMap?: K8sConfigMapItem | null;
  readonly cmId: string;
  readonly cmName: string;
  readonly onNameChange: (value: string) => void;
  readonly rows: readonly ConfigRow[];
  readonly isImportDropdownOpen: boolean;
  readonly onToggleImportDropdown: () => void;
  readonly existingConfigMaps: readonly K8sConfigMapItem[];
  readonly onImport: (sourceCm: K8sConfigMapItem) => void;
  readonly importDropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly onAddRow: () => void;
  readonly onInputFocusOrChange: (
    elem: HTMLInputElement,
    rowId: string,
    field: 'key' | 'value',
    value?: string
  ) => void;
  readonly onRemoveRow: (id: string) => void;
  readonly activeDropdown: ActiveDropdownState | null;
  readonly dropdownPos: DropdownPosition | null;
  readonly activeRow: ConfigRow | undefined;
  readonly filteredKeys: Array<{ key: string; description?: string }>;
  readonly filteredValues: readonly { value: string; description?: string }[];
  readonly portalContainerRef: React.RefObject<HTMLDivElement | null>;
  readonly setPortalSelectedIndex: (index: number) => void;
  readonly onSelectKey: (key: string) => void;
  readonly onSelectValue: (value: string) => void;
}

export const ConfigMapFormView: React.FC<ConfigMapFormViewProps> = ({
  isDark,
  onBackToList,
  attachedComponents,
  availableComponents,
  onRemoveComponent,
  onAttachComponent,
  hasExistingItem,
  activeItem,
  initialConfigMap,
  cmId,
  cmName,
  onNameChange,
  rows,
  isImportDropdownOpen,
  onToggleImportDropdown,
  existingConfigMaps,
  onImport,
  importDropdownRef,
  onAddRow,
  onInputFocusOrChange,
  onRemoveRow,
  activeDropdown,
  dropdownPos,
  activeRow,
  filteredKeys,
  filteredValues,
  portalContainerRef,
  setPortalSelectedIndex,
  onSelectKey,
  onSelectValue,
}) => (
  <div className="space-y-4">
    <div className="section-header-bordered">
      <button
        type="button"
        data-testid="configmap-header-back-button"
        onClick={onBackToList}
        className="flex items-center gap-1.5 text-xs text-teal-400 hover:text-teal-300 font-medium transition-colors cursor-pointer"
      >
        <ArrowLeft size={13} />
        <span>Back to ConfigMap list</span>
      </button>
    </div>

    {/* Tagify Related Component Section */}
    <ConfigMapComponentSection
      attachedComponents={attachedComponents}
      availableComponents={availableComponents}
      onRemoveComponent={onRemoveComponent}
      onAttachComponent={onAttachComponent}
      isDark={isDark}
    />

    {hasExistingItem && (
      <div>
        <label htmlFor="configmap-id-input" className="form-label">
          ConfigMap ID
        </label>
        <input
          id="configmap-id-input"
          data-testid="configmap-id-input"
          type="text"
          value={activeItem?.id || initialConfigMap?.id || cmId}
          readOnly
          disabled
          className={classNames(
            "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none cursor-not-allowed opacity-75 select-none",
            isDark
              ? "bg-slate-900 border-slate-800 text-slate-400"
              : "bg-slate-100 border-slate-200 text-slate-500"
          )}
        />
      </div>
    )}

    {/* ConfigMap Name */}
    <div>
      <label htmlFor="configmap-name-input" className="form-label">
        ConfigMap Name
      </label>
      <input
        id="configmap-name-input"
        data-testid="configmap-name-input"
        type="text"
        value={cmName}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="e.g. app-config"
        maxLength={63}
        className={classNames(
          "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-teal-500/50 transition-all",
          isDark
            ? "bg-slate-950 border-slate-800 text-slate-100"
            : "bg-slate-50 border-slate-300 text-slate-900"
        )}
      />
    </div>

    {/* Postman-style Key-Value Table */}
    <div className={classNames("space-y-3 pt-2 border-t", isDark ? "border-slate-800/40" : "border-slate-200")}>
      <div className="flex items-center justify-between">
        <div>
          <p className={classNames("text-xs font-semibold", isDark ? "text-slate-300" : "text-slate-700")}>Data (Key-Value)</p>
          <p className={classNames("text-[11px]", isDark ? "text-slate-400" : "text-slate-500")}>Type text or choose suggestions from dropdown for simulation parameters.</p>
        </div>
        <div className="flex items-center gap-2">
          <ConfigMapImportDataDropdown
            isOpen={isImportDropdownOpen}
            onToggleOpen={onToggleImportDropdown}
            existingConfigMaps={existingConfigMaps}
            onImport={onImport}
            isDark={isDark}
            dropdownRef={importDropdownRef}
          />
          <button
            type="button"
            onClick={onAddRow}
            className="flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-teal-600/20 text-teal-400 border border-teal-500/30 hover:bg-teal-600/30 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Row
          </button>
        </div>
      </div>

      {/* Rows Container */}
      {rows.length === 0 ? (
        <div className="text-center py-6 border border-dashed rounded-lg border-slate-800 text-slate-500 text-xs">
          No key-value pairs added. Click "Add Row" to begin.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2 px-3 py-1 text-[10px] uppercase font-bold tracking-wider text-slate-400 select-none">
            <span className="flex-1">Key</span>
            <span className="flex-1">Value</span>
            <span className="w-7 text-right"></span>
          </div>
          {rows.map((row) => (
            <ConfigMapRowItem
              key={row.id}
              row={row}
              isDark={isDark}
              onFocusOrChange={onInputFocusOrChange}
              onRemove={onRemoveRow}
            />
          ))}
        </div>
      )}
    </div>

    {/* Viewport Fixed Autocomplete Portal */}
    <ConfigMapAutocompletePortal
      activeDropdown={activeDropdown}
      dropdownPos={dropdownPos}
      activeRowId={activeRow?.id || null}
      isDark={isDark}
      filteredKeys={filteredKeys}
      filteredValues={filteredValues}
      portalContainerRef={portalContainerRef}
      setPortalSelectedIndex={setPortalSelectedIndex}
      onSelectKey={onSelectKey}
      onSelectValue={onSelectValue}
    />
  </div>
);
