import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { K8sRoleItem } from '@/types';
import { useFlowStore } from '@/store';
import { RecordedProfileList } from '@/features/workload/RecordedProfileList';
import {
  ProfileModalFooter,
  useRecordedProfileModal,
} from '@/features/workload/ProfileModalParts';
import { useRoleModal } from './useRoleModal';
import { RoleModalForm, RoleModalFormFooter } from './RoleModalForm';
import type { RoleModalMode } from './RoleModalForm';
import { deleteRoleLibraryItem, duplicateRoleLibraryItem } from './roleItemActions';
import {
  getRoleListEmptyText,
  getRoleModalSubtitle,
  getRoleModalTitle,
  resolveAttachTargetNode,
  ROLE_DETAIL_COLUMNS,
} from './roleModalHelpers';

interface RoleModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialRole?: K8sRoleItem | null;
  readonly onSave: (roleItem: K8sRoleItem, targetNodeId?: string) => void;
  readonly initialViewMode?: RoleModalMode;
}

/**
 * RoleModal component for attaching and editing Kubernetes RBAC Roles & RoleBindings.
 *
 * @param props RoleModalProps
 * @returns JSX Element | null
 */
export const RoleModal: React.FC<RoleModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialRole,
  onSave,
  initialViewMode = 'form',
}) => {
  const savedRoles = useFlowStore((state) => state.savedRoles);
  const nodes = useFlowStore((state) => state.nodes);
  const configuringNodeId = useFlowStore((state) => state.configuringNodeId);
  const attachTargetNode = resolveAttachTargetNode(targetNodeId, nodes, configuringNodeId);
  const effectiveTargetLabel = attachTargetNode
    ? String(attachTargetNode.data?.label || attachTargetNode.id)
    : targetNodeLabel;
  const needsExplicitTarget = Boolean(targetNodeId?.startsWith('cluster-') && attachTargetNode);
  const saveRoleWithTarget = (roleItem: K8sRoleItem) => {
    if (needsExplicitTarget && attachTargetNode) {
      onSave(roleItem, attachTargetNode.id);
      return;
    }
    onSave(roleItem);
  };
  const roleModal = useRoleModal({
    isOpen,
    targetNodeId: attachTargetNode?.id ?? targetNodeId,
    initialRole,
    onClose,
    onSave: saveRoleWithTarget,
  });
  const {
    mode,
    setMode,
    search,
    setSearch,
    overviewItems,
    handleNew,
    handleSelect,
  } = useRecordedProfileModal<K8sRoleItem>({
    isOpen,
    initialItem: initialRole,
    initialViewMode,
    resourceType: 'Role',
    savedResources: savedRoles,
    loadItem: roleModal.loadRole,
  });

  if (!isOpen) return null;

  const isListView = mode === 'list';
  const hasExistingRole = Boolean(roleModal.editingItemId || initialRole);
  const canCreateRole = Boolean(attachTargetNode);
  const footer = isListView ? (
    <ProfileModalFooter
      mode={mode}
      colorMode={roleModal.colorMode}
      hasExistingProfile={hasExistingRole}
      noun="Role"
      accent="purple"
      onNew={handleNew}
      onClose={onClose}
      onSave={roleModal.handleSave}
      canCreate={canCreateRole}
    />
  ) : (
    <RoleModalFormFooter
      colorMode={roleModal.colorMode}
      hasExistingRole={hasExistingRole}
      onClose={onClose}
      onSave={roleModal.handleSave}
    />
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={getRoleModalTitle(isListView, hasExistingRole)}
      subtitle={getRoleModalSubtitle(isListView, effectiveTargetLabel)}
      icon={ShieldCheck}
      iconColorClass="text-indigo-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[70vh]"
      footer={footer}
    >
      {isListView && (
        <RecordedProfileList
          colorMode={roleModal.colorMode}
          rows={overviewItems}
          search={search}
          onSearchChange={setSearch}
          activeProfileId={roleModal.editingItemId}
          accent="purple"
          icon={ShieldCheck}
          emptyText={getRoleListEmptyText(canCreateRole)}
          detailColumns={ROLE_DETAIL_COLUMNS}
          onReuse={(row) => {
            saveRoleWithTarget(row.rawItem as K8sRoleItem);
            onClose();
          }}
          onEdit={(row) => handleSelect(row.rawItem as K8sRoleItem)}
          onDuplicate={(row) => {
            duplicateRoleLibraryItem(row.id);
          }}
          onDelete={(row) => {
            deleteRoleLibraryItem(row.id, row.name);
          }}
        />
      )}

      {!isListView && (
        <RoleModalForm
          form={roleModal}
          initialViewMode={initialViewMode}
          onBackToList={() => setMode('list')}
        />
      )}
    </Modal>
  );
};
