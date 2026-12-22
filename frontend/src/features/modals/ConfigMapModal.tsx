import React from 'react';
import { Settings, ArrowLeft as ArrowLeftIcon } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { ConfigMapListView } from './ConfigMapListView';
import { ConfigMapPrecedenceView } from './ConfigMapPrecedenceView';
import { ResourceModalFooter } from './ResourceModalFooter';
import { ConfigMapFormView } from './ConfigMapFormView';
import { getModalTitle, getModalSubtitle } from './configMapModalActions';
import type { ConfigMapModalProps } from './configMapModalActions';
import { useConfigMapModalContainer } from './useConfigMapModalContainer';

export type {
  ConfigMapModalMode,
  ConfigMapModalProps,
} from './configMapModalActions';
export {
  findAllAttachedComponents,
  syncNodesConfigMap,
  mergeAttachedComponents,
} from './configMapModalActions';

/**
 * Modal for creating/editing a ConfigMap (or editing its attached components),
 * including component attach UI and config data editor.
 *
 * @param props - `ConfigMapModalProps` (isOpen, onClose, targetNodeId, targetNodeLabel, initialConfigMap, ...).
 * @returns Modal JSX.
 */
export const ConfigMapModal: React.FC<ConfigMapModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialConfigMap,
  initialViewMode,
  onSave,
}) => {
  const {
    mode,
    setMode,
    selectedProfile,
    setSelectedProfile,
    search,
    setSearch,
    isDark,
    filteredItems,
    handleEditFromList,
    handleDeleteFromList,
    handleAddNewFromList,
    profileItems,
    attachedComponents,
    availableComponents,
    handleRemoveComponent,
    handleAttachComponent,
    activeItem,
    cmId,
    cmName,
    setCmName,
    rows,
    isImportDropdownOpen,
    setIsImportDropdownOpen,
    importDropdownRef,
    existingConfigMapsWithData,
    handleUseExistingConfigMap,
    portalContainerRef,
    setPortalSelectedIndex,
    handleRowChange,
    setActiveDropdown,
    activeDropdown,
    dropdownPos,
    activeRow,
    filteredKeys,
    filteredValues,
    handleAddRow,
    handleInputFocusOrChange,
    handleRemoveRow,
    handleSaveModal,
  } = useConfigMapModalContainer({
    isOpen,
    onClose,
    targetNodeId,
    targetNodeLabel,
    initialConfigMap,
    initialViewMode,
    onSave,
  });

  const hasExistingItem = Boolean(activeItem || initialConfigMap);
  const modalTitle = getModalTitle(mode, hasExistingItem, selectedProfile);
  const modalSubtitle = getModalSubtitle(mode, filteredItems.length, targetNodeLabel, selectedProfile);

  const footer = (
    <ResourceModalFooter
      mode={mode}
      isDark={isDark}
      onAddNewFromList={handleAddNewFromList}
      onClose={onClose}
      onBackToMode={() => setMode('list')}
      onSave={handleSaveModal}
      addNewButtonLabel="+ Add ConfigMap"
      saveButtonLabel={hasExistingItem ? 'Update ConfigMap' : 'Attach ConfigMap'}
      accentColor="teal"
      backButtonTestId="configmap-back-button"
      profileBackButtonTestId="configmap-footer-back-button"
    />
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      icon={Settings}
      iconColorClass="text-teal-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={footer}
    >
      {mode === 'list' && (
        <ConfigMapListView
          search={search}
          onSearchChange={setSearch}
          items={filteredItems}
          isDark={isDark}
          onEditItem={handleEditFromList}
          onDeleteItem={handleDeleteFromList}
          onSelectProfile={(pName) => {
            setSelectedProfile(pName);
            setMode('profile');
          }}
        />
      )}

      {mode === 'profile' && (
        <div className="space-y-4">
          <div className="section-header-bordered">
            <button
              type="button"
              data-testid="configmap-profile-back-button"
              onClick={() => setMode('list')}
              className="flex items-center gap-1.5 text-xs text-teal-400 hover:text-teal-300 font-medium transition-colors cursor-pointer"
            >
              <ArrowLeftIcon />
              <span>Back to ConfigMap list</span>
            </button>
            <span className="mono-muted">
              Profile: <strong className="text-teal-400">{selectedProfile}</strong>
            </span>
          </div>

          <ConfigMapPrecedenceView
            profileName={selectedProfile}
            items={profileItems}
            isDark={isDark}
            onEditItem={handleEditFromList}
            onDeleteItem={handleDeleteFromList}
            onAddNewConfigMap={handleAddNewFromList}
          />
        </div>
      )}

      {mode === 'form' && (
        <ConfigMapFormView
          isDark={isDark}
          onBackToList={() => setMode('list')}
          attachedComponents={attachedComponents}
          availableComponents={availableComponents}
          onRemoveComponent={handleRemoveComponent}
          onAttachComponent={handleAttachComponent}
          hasExistingItem={hasExistingItem}
          activeItem={activeItem}
          initialConfigMap={initialConfigMap}
          cmId={cmId}
          cmName={cmName}
          onNameChange={setCmName}
          rows={rows}
          isImportDropdownOpen={isImportDropdownOpen}
          onToggleImportDropdown={() => setIsImportDropdownOpen((prev) => !prev)}
          existingConfigMaps={existingConfigMapsWithData}
          onImport={handleUseExistingConfigMap}
          importDropdownRef={importDropdownRef}
          onAddRow={handleAddRow}
          onInputFocusOrChange={handleInputFocusOrChange}
          onRemoveRow={handleRemoveRow}
          activeDropdown={activeDropdown}
          dropdownPos={dropdownPos}
          activeRow={activeRow}
          filteredKeys={filteredKeys}
          filteredValues={filteredValues}
          portalContainerRef={portalContainerRef}
          setPortalSelectedIndex={setPortalSelectedIndex}
          onSelectKey={(key) => {
            handleRowChange(activeRow!.id, 'key', key);
            setActiveDropdown(null);
          }}
          onSelectValue={(value) => {
            handleRowChange(activeRow!.id, 'value', value);
            setActiveDropdown(null);
          }}
        />
      )}
    </Modal>
  );
};
