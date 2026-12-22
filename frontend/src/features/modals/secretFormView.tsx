import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { K8sSecretItem } from '@/types';
import type { ComponentOption, KeyValueItem } from '@/features/ui/formTypes';
import { KeyValueFormSection } from './KeyValueFormSection';
import { ConfigMapComponentSection } from './ConfigMapComponentSection';
import { SecretImportDataDropdown } from './SecretImportDataDropdown';
import { ResourceModalFooter } from './ResourceModalFooter';

export interface SecretModalFooterProps {
  readonly mode: 'form' | 'list' | 'profile';
  readonly isDark: boolean;
  readonly hasExistingItem: boolean;
  readonly onAddNewFromList: () => void;
  readonly onClose: () => void;
  readonly onBackToMode: () => void;
  readonly onSave: () => void;
}

export const SecretModalFooter: React.FC<SecretModalFooterProps> = ({
  mode,
  isDark,
  hasExistingItem,
  onAddNewFromList,
  onClose,
  onBackToMode,
  onSave,
}) => (
  <ResourceModalFooter
    mode={mode}
    isDark={isDark}
    onAddNewFromList={onAddNewFromList}
    onClose={onClose}
    onBackToMode={onBackToMode}
    onSave={onSave}
    addNewButtonLabel="+ Add Secret"
    saveButtonLabel={hasExistingItem ? 'Update Secret' : 'Attach Secret'}
    accentColor="rose"
    backButtonTestId="secret-back-button"
    closeButtonTestId="secret-list-close-button"
    profileBackButtonTestId="secret-footer-back-button"
  />
);

export interface SecretFormViewProps {
  readonly isDark: boolean;
  readonly colorMode: 'dark' | 'light';
  readonly activeItem: K8sSecretItem | null;
  readonly initialSecret?: K8sSecretItem | null;
  readonly secretId: string;
  readonly hasExistingItem: boolean;
  readonly secretName: string;
  readonly setSecretName: (value: string) => void;
  readonly secretType: string;
  readonly setSecretType: (value: string) => void;
  readonly attachedComponents: ComponentOption[];
  readonly availableComponents: ComponentOption[];
  readonly onRemoveComponent: (componentId: string) => void;
  readonly onAttachComponent: (comp: ComponentOption) => void;
  readonly existingSecrets: K8sSecretItem[];
  readonly isImportDropdownOpen: boolean;
  readonly onToggleImportDropdown: () => void;
  readonly onUseExistingSecret: (sourceSec: K8sSecretItem) => void;
  readonly importDropdownRef: React.RefObject<HTMLDivElement | null>;
  readonly dataItems: KeyValueItem[];
  readonly onAddField: () => void;
  readonly onRemoveField: (id: string) => void;
  readonly onUpdateField: (id: string, field: 'key' | 'value', value: string) => void;
  readonly onBack: () => void;
}

export const SecretFormView: React.FC<SecretFormViewProps> = ({
  isDark,
  colorMode,
  activeItem,
  initialSecret,
  secretId,
  hasExistingItem,
  secretName,
  setSecretName,
  secretType,
  setSecretType,
  attachedComponents,
  availableComponents,
  onRemoveComponent,
  onAttachComponent,
  existingSecrets,
  isImportDropdownOpen,
  onToggleImportDropdown,
  onUseExistingSecret,
  importDropdownRef,
  dataItems,
  onAddField,
  onRemoveField,
  onUpdateField,
  onBack,
}) => (
  <div className="space-y-4">
    <div className="section-header-bordered">
      <button
        type="button"
        data-testid="secret-header-back-button"
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 font-medium transition-colors cursor-pointer"
      >
        <ArrowLeft size={13} />
        <span>Back to Secret list</span>
      </button>
    </div>

    {/* Tagify Related Component Section */}
    <ConfigMapComponentSection
      attachedComponents={attachedComponents}
      availableComponents={availableComponents}
      onRemoveComponent={onRemoveComponent}
      onAttachComponent={onAttachComponent}
      isDark={isDark}
      accentColor="indigo"
    />

    {hasExistingItem && (
      <div>
        <label htmlFor="secret-id-input" className="form-label">
          Secret ID
        </label>
        <input
          id="secret-id-input"
          data-testid="secret-id-input"
          type="text"
          value={activeItem?.id || secretId || initialSecret?.id}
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

    {/* Secret Name & Type */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div>
        <label htmlFor="secret-name-input" className="form-label">
          Secret Name
        </label>
        <input
          id="secret-name-input"
          data-testid="secret-name-input"
          type="text"
          value={secretName}
          onChange={(e) => setSecretName(e.target.value)}
          placeholder="e.g. app-secret"
          maxLength={63}
          className={classNames(
            "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-rose-500/50 transition-all",
            isDark
              ? "bg-slate-950 border-slate-800 text-slate-100"
              : "bg-slate-50 border-slate-300 text-slate-900"
          )}
        />
      </div>
      <div>
        <label htmlFor="secret-type-select" className="form-label">
          Secret Type
        </label>
        <select
          id="secret-type-select"
          data-testid="secret-type-select"
          value={secretType}
          onChange={(e) => setSecretType(e.target.value)}
          className={classNames(
            "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-rose-500/50 transition-all",
            isDark
              ? "bg-slate-950 border-slate-800 text-slate-100"
              : "bg-slate-50 border-slate-300 text-slate-900"
          )}
        >
          <option value="Opaque">Opaque</option>
          <option value="kubernetes.io/service-account-token">Service Account Token</option>
          <option value="kubernetes.io/dockercfg">Docker Config</option>
          <option value="kubernetes.io/basic-auth">Basic Auth</option>
          <option value="kubernetes.io/ssh-auth">SSH Auth</option>
          <option value="kubernetes.io/tls">TLS</option>
        </select>
      </div>
    </div>

    {/* Key-Value Data Section with Use Existing dropdown */}
    <div className="space-y-3 pt-2 border-t border-slate-800/40">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-400">Secret Data (Key - Value Pairs)</span>
        <div className="flex items-center gap-2">
          <SecretImportDataDropdown
            isOpen={isImportDropdownOpen}
            onToggleOpen={onToggleImportDropdown}
            existingSecrets={existingSecrets}
            onImport={onUseExistingSecret}
            isDark={isDark}
            dropdownRef={importDropdownRef}
          />
        </div>
      </div>

      <KeyValueFormSection
        items={dataItems}
        colorMode={colorMode}
        accentColor="indigo"
        onAddField={onAddField}
        onRemoveField={onRemoveField}
        onUpdateField={onUpdateField}
        keyPlaceholder="KEY (e.g. DB_PASSWORD)"
        valuePlaceholder="Secret Value"
        valueInputType="text"
        sectionTitle=""
      />
    </div>
  </div>
);
