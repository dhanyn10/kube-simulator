import React, { useState, useEffect, useRef } from 'react';
import { Lock } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { K8sSecretItem } from '@/types';
import { useFlowStore } from '@/store';
import { getActiveProfileName } from '@/store/useFlowStore';
import { useSecretModal } from './useSecretModal';
import {
  findAllAttachedSecretComponents,
  mergeAttachedSecretComponents,
  removeSecretFromNodeOrStore,
  detachSecretComponent,
  attachSecretComponent,
  getSecretModalTitle,
  getSecretModalSubtitle,
} from './secretModalHelpers';
import { buildSecretModalSaveItem } from './secretModalActions';
import { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import { ComponentOption } from './ConfigMapComponentSection';
import { SecretListView } from './SecretListView';
import { useOutsideMouseDown } from '@/hooks/useOutsideMouseDown';
import { SecretFormView, SecretModalFooter } from './secretFormView';
import { SecretProfileView } from './secretProfileView';
import { useSecretModalData } from './useSecretModalData';

export type SecretModalMode = 'form' | 'list' | 'profile';

export interface SecretModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialSecret?: K8sSecretItem | null;
  readonly initialViewMode?: 'form' | 'list';
  readonly onSave: (secretItem: K8sSecretItem) => void;
}

export { findAllAttachedSecretComponents, syncNodesSecret, mergeAttachedSecretComponents, removeSecretFromNodeOrStore } from './secretAttachmentHelpers';


/**
 * Modal for creating/editing a Secret (secret data editor + attached-component sync helpers).
 *
 * @param props - `SecretModalProps` (isOpen, onClose, targetNodeId, targetNodeLabel, initialSecret, ...).
 * @returns Modal JSX.
 */
export const SecretModal: React.FC<SecretModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialSecret,
  initialViewMode,
  onSave,
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';
  const nodes = useFlowStore((state) => state.nodes);
  const currentProject = useFlowStore((state) => state.currentProject);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const addLog = useFlowStore((state) => state.addLog);
  const savedSecrets = useFlowStore((state) => state.savedSecrets);
  const deleteSavedSecret = useFlowStore((state) => state.deleteSavedSecret);

  const [mode, setMode] = useState<SecretModalMode>('form');
  const [activeItem, setActiveItem] = useState<K8sSecretItem | null>(initialSecret || null);
  const [selectedProfile, setSelectedProfile] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const {
    secretId,
    secretName,
    setSecretName,
    secretType,
    setSecretType,
    dataItems,
    handleAddField,
    handleRemoveField,
    handleUpdateField,
    loadSecret,
  } = useSecretModal(isOpen, targetNodeId, initialSecret, onSave, onClose) as any;

  const [isImportDropdownOpen, setIsImportDropdownOpen] = useState(false);
  const importDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialViewMode === 'list') {
      setMode('list');
    } else {
      setMode('form');
    }
  }, [isOpen, initialViewMode, initialSecret?.id]);

  const currentProfileName = getActiveProfileName(currentProject);
  const {
    attachedComponents,
    setAttachedComponents,
    filteredItems,
    profileItems,
    availableComponents,
    existingSecrets,
  } = useSecretModalData({
    isOpen,
    nodes,
    savedSecrets,
    currentProfileName,
    search,
    selectedProfile,
    activeItem,
    initialSecret,
    secretId,
    targetNodeId,
    targetNodeLabel,
  });

  useOutsideMouseDown(importDropdownRef, isImportDropdownOpen, () => {
    setIsImportDropdownOpen(false);
  });

  if (!isOpen) return null;

  const handleEditFromList = (item: OverviewItem) => {
    loadSecret(item.rawItem);
    setActiveItem(item.rawItem);
    setSelectedProfile(null);
    const comps = findAllAttachedSecretComponents(
      item.rawItem.id,
      item.rawItem.name,
      nodes,
      item.rawItem.resourceName || (item.ownerNode.id !== 'cluster-storage' ? item.ownerNode.label : undefined)
    );
    setAttachedComponents(comps);
    setMode('form');
  };

  const handleAddNewFromList = () => {
    loadSecret(null);
    setActiveItem(null);
    setSelectedProfile(null);
    setAttachedComponents([]);
    setMode('form');
  };

  const handleDeleteFromList = (item: OverviewItem) => {
    removeSecretFromNodeOrStore(item, nodes, updateNodeData, addLog, deleteSavedSecret);
  };

  const handleRemoveComponent = (componentId: string) => {
    const targetSecId = activeItem?.id || initialSecret?.id || secretId;
    const oldSecName = initialSecret?.name || activeItem?.name;
    detachSecretComponent({
      nodes,
      componentId,
      targetSecId,
      secretName,
      oldSecName,
      updateNodeData,
      addLog,
    });
    setAttachedComponents((prev) => prev.filter((c) => c.id !== componentId));
  };

  const handleAttachComponent = (comp: ComponentOption) => {
    const targetId = activeItem?.id || initialSecret?.id || secretId || `secret-${Date.now()}`;
    const validData = dataItems
      .filter((item: any) => item.key.trim() !== '')
      .map((item: any) => ({ key: item.key.trim(), value: item.value }));
    attachSecretComponent({
      nodes,
      comp,
      targetId,
      secretName,
      secretType,
      validData,
      updateNodeData,
      addLog,
    });
    setAttachedComponents((prev) => [...prev.filter((c) => c.id !== comp.id), comp]);
  };

  const handleUseExistingSecret = (sourceSec: K8sSecretItem) => {
    loadSecret(sourceSec);
    const nextAttached = mergeAttachedSecretComponents(attachedComponents, sourceSec, nodes);
    setAttachedComponents(nextAttached);
    setIsImportDropdownOpen(false);
    addLog(
      'info',
      `[Secret] Selected existing Secret '${sourceSec.name}' for component '${targetNodeLabel || targetNodeId || 'canvas'}'`,
      'UI'
    );
  };

  const handleSaveModal = () => {
    const secretItem = buildSecretModalSaveItem({
      nodes,
      dataItems,
      activeItem,
      initialSecret,
      secretId,
      secretName,
      secretType,
      attachedComponents,
      currentProfileName,
      updateNodeData,
    });

    onSave(secretItem);
    setActiveItem(null);
    setAttachedComponents([]);
    setMode('list');
  };

  const hasExistingItem = Boolean(activeItem || initialSecret);
  const modalTitle = getSecretModalTitle(mode, hasExistingItem, selectedProfile);
  const modalSubtitle = getSecretModalSubtitle(mode, filteredItems.length, targetNodeLabel, selectedProfile);

  const footer = (
    <SecretModalFooter
      mode={mode}
      isDark={isDark}
      hasExistingItem={hasExistingItem}
      onAddNewFromList={handleAddNewFromList}
      onClose={onClose}
      onBackToMode={() => setMode('list')}
      onSave={handleSaveModal}
    />
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      icon={Lock}
      iconColorClass="text-rose-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[75vh]"
      footer={footer}
    >
      {mode === 'list' && (
        <SecretListView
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
        <SecretProfileView
          selectedProfile={selectedProfile}
          profileItems={profileItems}
          isDark={isDark}
          onEditItem={handleEditFromList}
          onDeleteItem={handleDeleteFromList}
          onBack={() => setMode('list')}
        />
      )}

      {mode === 'form' && (
        <SecretFormView
          isDark={isDark}
          colorMode={colorMode}
          activeItem={activeItem}
          initialSecret={initialSecret}
          secretId={secretId}
          hasExistingItem={hasExistingItem}
          secretName={secretName}
          setSecretName={setSecretName}
          secretType={secretType}
          setSecretType={setSecretType}
          attachedComponents={attachedComponents}
          availableComponents={availableComponents}
          onRemoveComponent={handleRemoveComponent}
          onAttachComponent={handleAttachComponent}
          existingSecrets={existingSecrets}
          isImportDropdownOpen={isImportDropdownOpen}
          onToggleImportDropdown={() => setIsImportDropdownOpen((prev) => !prev)}
          onUseExistingSecret={handleUseExistingSecret}
          importDropdownRef={importDropdownRef}
          dataItems={dataItems}
          onAddField={handleAddField}
          onRemoveField={handleRemoveField}
          onUpdateField={handleUpdateField}
          onBack={() => setMode('list')}
        />
      )}
    </Modal>
  );
};
