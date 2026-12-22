import { useState, useEffect, useRef, useMemo } from 'react';
import { useFlowStore } from '@/store';
import { useConfigMapModal } from './useConfigMapModal';
import {
  getAvailableWorkloadComponents,
  appendTargetComponentOption,
} from '@/features/workload/podReplicaGroupHelpers';
import { extractUniqueRawItems } from './configMapModalHelpers';
import { centerDropdownItem } from '@/features/ui/autocompleteUtils';
import { useOutsideMouseDown } from '@/hooks/useOutsideMouseDown';
import {
  extractAllOverviewItems,
  filterOverviewItems,
} from '@/features/workload/attachedResourceOverviewHelpers';
import type { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { findAllAttachedComponents } from './configMapModalActions';
import { getActiveProfileName } from '@/store/useFlowStore';
import type { K8sConfigMapItem } from '@/types';
import type { ComponentOption } from '@/features/ui/formTypes';
import type { ConfigMapModalMode } from './configMapModalActions';
import {
  addNewConfigMapFromList,
  attachComponentToConfigMap,
  deleteConfigMapFromList,
  editConfigMapFromList,
  removeComponentFromConfigMap,
  saveConfigMapModal,
  selectExistingConfigMap,
} from './configMapModalHandlers';

interface UseConfigMapModalContainerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialConfigMap?: K8sConfigMapItem | null;
  readonly initialViewMode?: 'form' | 'list';
  readonly onSave: (configMapItem: K8sConfigMapItem) => void;
}

export const useConfigMapModalContainer = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialConfigMap,
  initialViewMode,
  onSave,
}: UseConfigMapModalContainerProps) => {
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
  return {
    mode,
    setMode,
    selectedProfile,
    setSelectedProfile,
    search,
    setSearch,
    isDark,
    cmName,
    setCmName,
    rows,
    activeItem,
    cmId,
    attachedComponents,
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
    isImportDropdownOpen,
    setIsImportDropdownOpen,
    importDropdownRef,
    portalContainerRef,
    setPortalSelectedIndex,
    filteredItems,
    profileItems,
    availableComponents,
    existingConfigMapsWithData,
    handleEditFromList,
    handleAddNewFromList,
    handleDeleteFromList,
    handleRemoveComponent,
    handleAttachComponent,
    handleUseExistingConfigMap,
    handleSaveModal,
  };
};
