import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Settings, Plus, ArrowLeft } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { ConfigMapListView } from './ConfigMapListView';
import { ConfigMapPrecedenceView } from './ConfigMapPrecedenceView';
import type { K8sConfigMapItem, K8sNodeData } from '@/types';
import { cn } from '@/lib/utils';
import { useConfigMapModal } from './useConfigMapModal';
import {
  getPodReplicaGroupInfo,
  getAvailableWorkloadComponents,
  appendTargetComponentOption,
} from '@/features/workload/podReplicaGroupHelpers';
import {
  buildConfigMapItem,
  extractUniqueRawItems,
} from './configMapModalHelpers';
import { centerDropdownItem } from '@/features/ui/autocompleteUtils';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import {
  extractAllOverviewItems,
  filterOverviewItems,
} from '@/features/workload/attachedResourceOverviewHelpers';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { persistConfigMapItem } from '@/storage/configMapStorage';
import { ConfigMapComponentSection } from './ConfigMapComponentSection';
import type { ComponentOption } from '@/features/ui/formTypes';
import { ConfigMapImportDataDropdown } from './ConfigMapImportDataDropdown';
import { ResourceModalFooter } from './ResourceModalFooter';
import { useOutsideMouseDown } from '@/hooks/useOutsideMouseDown';
import {
  findAllAttachedComponents,
  syncNodesConfigMap,
  mergeAttachedComponents,
  getModalTitle,
  getModalSubtitle,
  removeConfigMapFromNodeOrStore,
} from './configMapModalActions';
import type {
  ConfigMapModalMode,
  ConfigMapModalProps,
} from './configMapModalActions';
import { ConfigMapRowItem } from './ConfigMapRowItem';
import { ConfigMapAutocompletePortal } from './ConfigMapAutocompletePortal';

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
    loadConfigMap(item.rawItem);
    const comps = findAllAttachedComponents(
      item.rawItem.id,
      item.rawItem.name,
      nodes,
      item.rawItem.resourceName || (item.ownerNode.id !== 'cluster-storage' ? item.ownerNode.label : undefined)
    );
    setAttachedComponents(comps);
    setMode('form');
  };

  const handleAddNewFromList = () => {
    loadConfigMap(null);
    setAttachedComponents([]);
    setMode('form');
  };

  const handleDeleteFromList = (item: OverviewItem) => {
    removeConfigMapFromNodeOrStore(item, nodes, updateNodeData, deleteSavedConfigMap, addLog);
  };

  const handleRemoveComponent = (componentId: string) => {
    const targetCmId = activeItem?.id || initialConfigMap?.id;
    const oldCmName = initialConfigMap?.name || activeItem?.name;
    const targetNodes = nodes.filter((n) => {
      if (n.id === componentId) return true;
      const groupInfo = getPodReplicaGroupInfo(n);
      return groupInfo.isGroup && groupInfo.groupKey === componentId;
    });

    const removedKeys = new Set(
      [targetCmId, cmName, oldCmName].filter((key): key is string => Boolean(key))
    );

    targetNodes.forEach((node) => {
      const currentList: K8sConfigMapItem[] = (node.data as K8sNodeData)?.configMaps || [];
      const updatedList = currentList.filter(
        (c) => ![c.id, c.name].some((value) => removedKeys.has(value))
      );
      updateNodeData(node.id, { configMaps: updatedList });
      addLog(
        'info',
        `[ConfigMap] Removed attached component '${node.data?.label || node.id}' from ConfigMap '${cmName}'`,
        'UI'
      );
    });

    const remaining = attachedComponents.filter((c) => c.id !== componentId);
    setAttachedComponents(remaining);

    const targetId = targetCmId || cmId;
    const updatedRaw: K8sConfigMapItem = {
      ...activeItem,
      id: targetId,
      name: cmName.trim() || targetId,
      configData: rows.map((r) => ({ key: r.key, value: r.value })),
      profileName: activeItem?.profileName || currentProfileName,
      resourceName: remaining.length > 0 ? remaining.map((r) => r.label).join(', ') : '',
      resourceType: remaining.length > 0 ? remaining[0].type : undefined,
    };
    useFlowStore.getState().addOrUpdateSavedConfigMap(updatedRaw);
    void persistConfigMapItem(updatedRaw);

    setActiveItem(updatedRaw);
  };

  const handleAttachComponent = (comp: ComponentOption) => {
    const targetNodes = nodes.filter((n) => {
      if (n.id === comp.id) return true;
      const groupInfo = getPodReplicaGroupInfo(n);
      return groupInfo.isGroup && groupInfo.groupKey === comp.id;
    });
    const primaryNode = targetNodes[0];
    const targetLabel = comp.label;
    const targetType = primaryNode.type;

    const targetId = activeItem?.id || initialConfigMap?.id || cmId;
    const effectiveName = cmName.trim() || targetId;
    const updatedCm: K8sConfigMapItem = {
      ...activeItem,
      id: targetId,
      name: effectiveName,
      configData: rows.map((r) => ({ key: r.key, value: r.value })),
      profileName: activeItem?.profileName || currentProfileName,
      resourceName: targetLabel,
      resourceType: targetType,
    };

    targetNodes.forEach((node) => {
      const currentCMs: K8sConfigMapItem[] = (node.data as K8sNodeData)?.configMaps || [];
      const exists = currentCMs.some((c) => c.id === targetId || (cmName && c.name === cmName));
      const updatedCMs = exists
        ? currentCMs.map((c) => (c.id === targetId || (cmName && c.name === cmName) ? updatedCm : c))
        : [...currentCMs, updatedCm];
      updateNodeData(node.id, { configMaps: updatedCMs });
    });

    useFlowStore.getState().addOrUpdateSavedConfigMap(updatedCm);
    void persistConfigMapItem(updatedCm);
    if (!activeItem) setActiveItem(updatedCm);

    const nextAttached = [...attachedComponents.filter((c) => c.id !== comp.id), comp];
    setAttachedComponents(nextAttached);
    addLog(
      'info',
      `[ConfigMap] Attached ConfigMap '${cmName}' to component '${targetLabel}'`,
      'UI'
    );
  };

  const handleUseExistingConfigMap = (sourceCm: K8sConfigMapItem) => {
    loadConfigMap(sourceCm);
    if (sourceCm.profileName) {
      setSelectedProfile(sourceCm.profileName);
    }

    const nextAttached = mergeAttachedComponents(
      attachedComponents,
      sourceCm,
      nodes
    );
    setAttachedComponents(nextAttached);
    setIsImportDropdownOpen(false);
    addLog(
      'info',
      `[ConfigMap] Selected existing ConfigMap '${sourceCm.name}' for component '${targetNodeLabel || targetNodeId || 'canvas'}'`,
      'UI'
    );
  };

  const handleSaveModal = () => {
    const validRows = rows
      .filter((r) => r.key.trim() !== '')
      .map((r) => ({ key: r.key.trim(), value: r.value }));
    const targetId = activeItem?.id || initialConfigMap?.id || cmId;
    const effectiveName = cmName.trim() || targetId;
    const oldCmName = initialConfigMap?.name || activeItem?.name;
    const baseItem = buildConfigMapItem(targetId, effectiveName, validRows);

    const hasAttached = attachedComponents.length > 0;
    const targetResName = hasAttached ? attachedComponents.map((c) => c.label).join(', ') : '';
    const targetResType = hasAttached ? attachedComponents[0].type : undefined;
    const resolvedProfile = selectedProfile || activeItem?.profileName;

    const configMapItem: K8sConfigMapItem = {
      ...activeItem,
      ...baseItem,
      ...(resolvedProfile ? { profileName: resolvedProfile } : undefined),
      resourceName: targetResName,
      resourceType: targetResType,
    };

    const attachedIds = new Set(attachedComponents.map((c) => c.id));
    syncNodesConfigMap(nodes, targetId, cmName, oldCmName, configMapItem, attachedIds, updateNodeData);

    onSave(configMapItem);
    setActiveItem(null);
    setAttachedComponents([]);
    setMode('list');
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
              <ArrowLeft size={13} />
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
        <div className="space-y-4">
          <div className="section-header-bordered">
            <button
              type="button"
              data-testid="configmap-header-back-button"
              onClick={() => setMode('list')}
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
            onRemoveComponent={handleRemoveComponent}
            onAttachComponent={handleAttachComponent}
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
                className={cn(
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
              onChange={(e) => setCmName(e.target.value)}
              placeholder="e.g. app-config"
              maxLength={63}
              className={cn(
                "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-teal-500/50 transition-all",
                isDark
                  ? "bg-slate-950 border-slate-800 text-slate-100"
                  : "bg-slate-50 border-slate-300 text-slate-900"
              )}
            />
          </div>

          {/* Postman-style Key-Value Table */}
          <div className={cn("space-y-3 pt-2 border-t", isDark ? "border-slate-800/40" : "border-slate-200")}>
            <div className="flex items-center justify-between">
              <div>
                <p className={cn("text-xs font-semibold", isDark ? "text-slate-300" : "text-slate-700")}>Data (Key-Value)</p>
                <p className={cn("text-[11px]", isDark ? "text-slate-400" : "text-slate-500")}>Type text or choose suggestions from dropdown for simulation parameters.</p>
              </div>
              <div className="flex items-center gap-2">
                <ConfigMapImportDataDropdown
                  isOpen={isImportDropdownOpen}
                  onToggleOpen={() => setIsImportDropdownOpen((prev) => !prev)}
                  existingConfigMaps={existingConfigMapsWithData}
                  onImport={handleUseExistingConfigMap}
                  isDark={isDark}
                  dropdownRef={importDropdownRef}
                />
                <button
                  type="button"
                  onClick={handleAddRow}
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
                    onFocusOrChange={handleInputFocusOrChange}
                    onRemove={handleRemoveRow}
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
            onSelectKey={(key) => {
              handleRowChange(activeRow!.id, 'key', key);
              setActiveDropdown(null);
            }}
            onSelectValue={(value) => {
              handleRowChange(activeRow!.id, 'value', value);
              setActiveDropdown(null);
            }}
          />
        </div>
      )}
    </Modal>
  );
};
