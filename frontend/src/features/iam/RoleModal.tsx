import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { K8sRoleItem } from '@/types';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { RecordedProfileList } from '@/features/workload/RecordedProfileList';
import {
  ProfileFormBackButton,
  ProfileModalFooter,
  useRecordedProfileModal,
} from '@/features/workload/ProfileModalParts';
import { useRoleModal } from './useRoleModal';
import { RoleModalHeaderHint } from './RoleModalHeaderHint';
import { RoleSubjectsSection } from './RoleSubjectsSection';
import { RoleRulesSection } from './RoleRulesSection';
import { deleteRoleLibraryItem, duplicateRoleLibraryItem } from './roleItemActions';
import {
  getRoleScopeButtonClass,
  resolveAttachTargetNode,
  ROLE_DETAIL_COLUMNS,
} from './roleModalHelpers';

type RoleModalMode = 'form' | 'list';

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
  const effectiveTargetNodeId = attachTargetNode?.id ?? targetNodeId;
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
  const {
    colorMode,
    roleName,
    setRoleName,
    roleKind,
    setRoleKind,
    assignedUsers,
    userSearchQuery,
    setUserSearchQuery,
    isUserDropdownOpen,
    setIsUserDropdownOpen,
    userDropdownRef,
    rules,
    iamUsers,
    filteredAvailableUsers,
    handleAddRule,
    handleRemoveRule,
    handleUpdateRuleTags,
    toggleUserAssignment,
    handleOpenIamModal,
    handleSave,
    loadRole,
    editingItemId,
  } = useRoleModal({
    isOpen,
    targetNodeId: effectiveTargetNodeId,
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
    loadItem: loadRole,
  });

  if (!isOpen) return null;

  const isListView = mode === 'list';
  const hasExistingRole = Boolean(editingItemId || initialRole);
  const canCreateRole = Boolean(attachTargetNode);
  const footer = isListView ? (
    <ProfileModalFooter
      mode={mode}
      colorMode={colorMode}
      hasExistingProfile={hasExistingRole}
      noun="Role"
      accent="purple"
      onNew={handleNew}
      onClose={onClose}
      onSave={handleSave}
      canCreate={canCreateRole}
    />
  ) : (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={onClose}
        className={classNames(
          "modal-outline-btn",
          colorMode === 'dark'
            ? "border-slate-700 hover:bg-slate-800 text-slate-300"
            : "border-slate-300 hover:bg-slate-100 text-slate-700"
        )}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleSave}
        className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md transition-all cursor-pointer"
      >
        {hasExistingRole ? 'Update Role' : 'Attach Role'}
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isListView ? 'Role List' : hasExistingRole ? 'Edit Role & RoleBinding' : 'Attach RBAC Role & RoleBinding'}
      subtitle={isListView ? 'Manage reusable Role profiles across canvases' : effectiveTargetLabel ? `Target card: ${effectiveTargetLabel}` : 'Configure Role Permissions & RoleBinding Assignments'}
      icon={ShieldCheck}
      iconColorClass="text-indigo-400"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[70vh]"
      footer={footer}
    >
      {isListView && (
        <RecordedProfileList
          colorMode={colorMode}
          rows={overviewItems}
          search={search}
          onSearchChange={setSearch}
          activeProfileId={editingItemId}
          accent="purple"
          icon={ShieldCheck}
          emptyText={canCreateRole
            ? 'No recorded Role profiles yet. Click "+ New Role" to create one.'
            : 'No recorded Role profiles yet.'}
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
        <>
          {initialViewMode === 'list' && (
            <ProfileFormBackButton
              noun="Role"
              accentTextClass="text-indigo-400"
              testId="role-back-button"
              onBack={() => setMode('list')}
            />
          )}
          <RoleModalHeaderHint colorMode={colorMode} />

          <div className="space-y-4">
        <div>
          <label
            htmlFor="role-name-input"
            className={classNames(
              "block text-xs font-semibold mb-1",
              colorMode === 'dark' ? "text-slate-300" : "text-slate-800"
            )}
          >
            Role Name
          </label>
          <input
            id="role-name-input"
            type="text"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            placeholder="e.g. app-reader-role"
            maxLength={63}
            className={classNames(
              "w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 transition-all",
              colorMode === 'dark'
                ? "bg-slate-950 border-slate-800 text-slate-100 focus:ring-slate-400"
                : "bg-white border-slate-300 text-slate-900 focus:ring-slate-800"
            )}
          />
        </div>

        <div>
          <span
            className={classNames(
              "block text-xs font-semibold mb-1",
              colorMode === 'dark' ? "text-slate-300" : "text-slate-800"
            )}
          >
            Scope
          </span>
          <div className="flex gap-1.5">
            {(['Role', 'ClusterRole'] as const).map((kind) => {
              const selected = roleKind === kind;
              return (
                <button
                  key={`role-scope-${kind}`}
                  type="button"
                  onClick={() => setRoleKind(kind)}
                  className={classNames(
                    "px-2.5 py-1.5 rounded-md text-[11px] font-mono border transition-colors",
                    getRoleScopeButtonClass(selected, colorMode)
                  )}
                >
                  {kind}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            {roleKind === 'Role' ? 'Namespace-scoped permissions' : 'Cluster-wide permissions'}
          </p>
        </div>

        <RoleSubjectsSection
          iamUsers={iamUsers}
          assignedUsers={assignedUsers}
          userSearchQuery={userSearchQuery}
          isUserDropdownOpen={isUserDropdownOpen}
          colorMode={colorMode}
          filteredAvailableUsers={filteredAvailableUsers}
          userDropdownRef={userDropdownRef}
          onOpenIamModal={handleOpenIamModal}
          onSearchChange={setUserSearchQuery}
          onDropdownOpenChange={setIsUserDropdownOpen}
          onToggleAssignment={toggleUserAssignment}
        />

        <RoleRulesSection
          rules={rules}
          colorMode={colorMode}
          onAddRule={handleAddRule}
          onRemoveRule={handleRemoveRule}
          onUpdateRuleTags={handleUpdateRuleTags}
        />
          </div>
        </>
      )}
    </Modal>
  );
};
