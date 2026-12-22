import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Settings } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { ConfigMapListView } from './ConfigMapListView';
import { ConfigMapPrecedenceView } from './ConfigMapPrecedenceView';
import type { K8sConfigMapItem } from '@/types';
import { useConfigMapModal } from './useConfigMapModal';
import {
  getAvailableWorkloadComponents,
  appendTargetComponentOption,
} from '@/features/workload/podReplicaGroupHelpers';
import { extractUniqueRawItems } from './configMapModalHelpers';
import { centerDropdownItem } from '@/features/ui/autocompleteUtils';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import {
  extractAllOverviewItems,
  filterOverviewItems,
} from '@/features/workload/attachedResourceOverviewHelpers';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import type { ComponentOption } from '@/features/ui/formTypes';
import { ResourceModalFooter } from './ResourceModalFooter';
import { useOutsideMouseDown } from '@/hooks/useOutsideMouseDown';
import {
  findAllAttachedComponents,
  getModalTitle,
  getModalSubtitle,
} from './configMapModalActions';
import type {
  ConfigMapModalMode,
  ConfigMapModalProps,
} from './configMapModalActions';
import {
  addNewConfigMapFromList,
  attachComponentToConfigMap,
  deleteConfigMapFromList,
  editConfigMapFromList,
  removeComponentFromConfigMap,
  saveConfigMapModal,
  selectExistingConfigMap,
} from './configMapModalHandlers';
import { ConfigMapFormView } from './ConfigMapFormView';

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
  const [mode, setMode] = useState<ConfigMapModalMode>('form');
  const [selectedProfile, setSelectedProfile] = useState<string>('');
  const [search, setSearch] = useState('');

  const nodes = useFlowStore((state) => state.nodes);
  const currentProject = useFlowStore((state) => state.currentProject);
  const savedConfigMaps = useFlowStore((state) => state.savedConfigMaps);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const deleteSavedConfigMap = useFlowStore((state) => state.deleteSavedConfigMap);
  const addLog = useFlowStore((state) => state.addLog);

  const {
    isDark,
    cmName,
    setCmName,
    rows,
    activeItem,
    setActiveItem,
    cmId,
    loadConfigMap,
    activeDropdown,
    setActiveDropdown,
    dropdownPos,
    activeRow,
    filteredKeys,
    filteredValues,
    handleAddRow,
    handleRemoveRow,
    handleRowChange,
    handleInputFocusOrChange,
  } = useConfigMapModal({
    isOpen,
    onClose,
    targetNodeId,
    initialConfigMap,
    onSave,
  });

  const [attachedComponents, setAttachedComponents] = useState<ComponentOption[]>([]);
  const [isImportDropdownOpen, setIsImportDropdownOpen] = useState(false);
  const importDropdownRef = useRef<HTMLDivElement>(null);

  const portalContainerRef = useRef<HTMLDivElement>(null);
  const [portalSelectedIndex, setPortalSelectedIndex] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    if (initialViewMode === 'list') {
      setMode('list');
    } else {
      setMode('form');
    }
  }, [isOpen, initialViewMode, initialConfigMap?.id]);

  const initialKey = initialConfigMap
    ? (initialConfigMap.id || initialConfigMap.name || 'unnamed')
    : (targetNodeId || 'new');
  useEffect(() => {
    if (!isOpen) return;
    const initialCmId = initialConfigMap?.id;
    const initialCmName = initialConfigMap?.name;
    const resName = initialConfigMap?.resourceName;
    const currentNodes = useFlowStore.getState().nodes;
    const initialComps = findAllAttachedComponents(
      initialCmId,
      initialCmName,
      currentNodes,
      resName
    );

    const resolved = appendTargetComponentOption(
      initialComps,
      targetNodeId,
      targetNodeLabel,
      currentNodes
    );
    setAttachedComponents(resolved);
  }, [isOpen, initialKey, targetNodeId]);

  useOutsideMouseDown(importDropdownRef, isImportDropdownOpen, () => {
    setIsImportDropdownOpen(false);
  });

  useEffect(() => {
    setPortalSelectedIndex(0);
  }, [activeDropdown?.rowId, activeDropdown?.field]);

  useEffect(() => {
    if (portalContainerRef.current) {
      const total = activeDropdown?.field === 'key' ? filteredKeys.length : filteredValues.length;
      centerDropdownItem(portalContainerRef.current, portalSelectedIndex, total);
    }
  }, [portalSelectedIndex, activeDropdown?.field, filteredKeys.length, filteredValues.length]);

  const currentProfileName = getActiveProfileName(currentProject);
  const allItems = useMemo(
    () => extractAllOverviewItems(nodes, 'ConfigMap', savedConfigMaps, currentProfileName),
    [nodes, savedConfigMaps, currentProfileName]
  );
  const filteredItems = useMemo(
    () => filterOverviewItems(allItems, search, 'ConfigMap'),
    [allItems, search]
  );

  const profileItems = useMemo(
    () => allItems.filter((item) => item.profileName === selectedProfile),
    [allItems, selectedProfile]
  );

  const availableComponents = useMemo(() => getAvailableWorkloadComponents(nodes), [nodes]);

  const existingConfigMapsWithData = useMemo(
    () => extractUniqueRawItems<K8sConfigMapItem>(allItems, activeItem?.id || initialConfigMap?.id),
    [allItems, activeItem?.id, initialConfigMap?.id]
  );

  if (!isOpen) return null;

  const handleEditFromList = (item: OverviewItem) => {
    editConfigMapFromList(item, {
      nodes,
      loadConfigMap,
      setAttachedComponents,
      setMode,
    });
  };

  const handleAddNewFromList = () => {
    addNewConfigMapFromList({
      loadConfigMap,
      setAttachedComponents,
      setMode,
    });
  };

  const handleDeleteFromList = (item: OverviewItem) => {
    deleteConfigMapFromList(item, {
      nodes,
      updateNodeData,
      deleteSavedConfigMap,
      addLog,
    });
  };

  const handleRemoveComponent = (componentId: string) => {
    removeComponentFromConfigMap(componentId, {
      nodes,
      activeItem,
      initialConfigMap,
      cmId,
      cmName,
      rows,
      currentProfileName,
      attachedComponents,
      updateNodeData,
      addLog,
      setActiveItem,
      setAttachedComponents,
    });
  };

  const handleAttachComponent = (comp: ComponentOption) => {
    attachComponentToConfigMap(comp, {
      nodes,
      activeItem,
      initialConfigMap,
      cmId,
      cmName,
      rows,
      currentProfileName,
      attachedComponents,
      updateNodeData,
      addLog,
      setActiveItem,
      setAttachedComponents,
    });
  };

  const handleUseExistingConfigMap = (sourceCm: K8sConfigMapItem) => {
    selectExistingConfigMap(sourceCm, {
      nodes,
      attachedComponents,
      targetNodeLabel,
      targetNodeId,
      loadConfigMap,
      setSelectedProfile,
      setAttachedComponents,
      setIsImportDropdownOpen,
      addLog,
    });
  };

  const handleSaveModal = () => {
    saveConfigMapModal({
      nodes,
      rows,
      activeItem,
      initialConfigMap,
      cmId,
      cmName,
      attachedComponents,
      selectedProfile,
      updateNodeData,
      onSave,
      setActiveItem,
      setAttachedComponents,
      setMode,
    });
  };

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
