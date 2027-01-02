import React from 'react';
import { classNames } from '@/lib/utils';
import { RoleModalHeaderHint } from './RoleModalHeaderHint';
import { RoleSubjectsSection } from './RoleSubjectsSection';
import { RoleRulesSection } from './RoleRulesSection';
import { getRoleScopeButtonClass } from './roleModalHelpers';
import type { useRoleModal } from './useRoleModal';

export type RoleModalMode = 'form' | 'list';
type RoleModalFormState = ReturnType<typeof useRoleModal>;

interface RoleModalFormProps {
  readonly form: RoleModalFormState;
  readonly initialViewMode: RoleModalMode;
  readonly onBackToList: () => void;
}

export const RoleModalForm: React.FC<RoleModalFormProps> = ({
  form,
  initialViewMode,
  onBackToList,
}) => {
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
  } = form;

  return (
    <>
      {initialViewMode === 'list' && (
        <div className="section-header-bordered">
          <button
            type="button"
            data-testid="role-back-button"
            onClick={onBackToList}
            className="flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer text-indigo-400"
          >
            Back to Role list
          </button>
        </div>
      )}
      <RoleModalHeaderHint colorMode={colorMode} />

      <div className="space-y-4">
        <div>
          <label
            htmlFor="role-name-input"
            className={classNames(
              'block text-xs font-semibold mb-1',
              colorMode === 'dark' ? 'text-slate-300' : 'text-slate-800'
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
              'w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 transition-all',
              colorMode === 'dark'
                ? 'bg-slate-950 border-slate-800 text-slate-100 focus:ring-slate-400'
                : 'bg-white border-slate-300 text-slate-900 focus:ring-slate-800'
            )}
          />
        </div>

        <div>
          <span
            className={classNames(
              'block text-xs font-semibold mb-1',
              colorMode === 'dark' ? 'text-slate-300' : 'text-slate-800'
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
                    'px-2.5 py-1.5 rounded-md text-[11px] font-mono border transition-colors',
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
  );
};

interface RoleModalFormFooterProps {
  readonly colorMode: string;
  readonly hasExistingRole: boolean;
  readonly onClose: () => void;
  readonly onSave: () => void;
}

export const RoleModalFormFooter: React.FC<RoleModalFormFooterProps> = ({
  colorMode,
  hasExistingRole,
  onClose,
  onSave,
}) => (
  <div className="flex items-center justify-end gap-2">
    <button
      type="button"
      onClick={onClose}
      className={classNames(
        'modal-outline-btn',
        colorMode === 'dark'
          ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
          : 'border-slate-300 hover:bg-slate-100 text-slate-700'
      )}
    >
      Cancel
    </button>
    <button
      type="button"
      onClick={onSave}
      className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md transition-all cursor-pointer"
    >
      {hasExistingRole ? 'Update Role' : 'Attach Role'}
    </button>
  </div>
);
