import React, { useState } from 'react';
import { User, Trash2, CheckCircle2, ArrowLeft, UserCheck, Edit3 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import type { KubeIAMPolicy, KubeIAMUser } from '@/types';
import { formatDateWithSeconds, type AttachedRoleInfo } from './kubeIamHelpers';
import { IAMUserEditView } from './IAMUserEditView';
import {
  IAMUserSummaryCards,
  IAMUserPolicyTable,
  IAMUserRoleBindingsTable,
} from './IAMUserDetailCards';

export interface IAMUserDetailViewProps {
  readonly user: KubeIAMUser;
  readonly isActive: boolean;
  readonly isDark: boolean;
  readonly attachedRoles: readonly AttachedRoleInfo[];
  readonly onBack: () => void;
  readonly onSelectActive: (username: string) => void;
  readonly onDeleteUser: (id: string) => void;
  readonly onNavigateToRole: (nodeId: string, nodeLabel: string) => void;
}

/**
 * Detailed IAM user view: summary cards, policies table, role bindings table, and user details.
 */
export const IAMUserDetailView: React.FC<IAMUserDetailViewProps> = ({
  user,
  isActive,
  isDark,
  attachedRoles,
  onBack,
  onSelectActive,
  onDeleteUser,
  onNavigateToRole,
}) => {
  const updateIamUser = useFlowStore((state) => state.updateIamUser);
  const activeIdentity = useFlowStore((state) => state.activeIdentity);
  const setActiveIdentity = useFlowStore((state) => state.setActiveIdentity);

  const [isEditing, setIsEditing] = useState(false);

  const handleFinishEdit = (newUsername: string, finalPolicies: KubeIAMPolicy[]) => {
    const isFull = finalPolicies.some((p) => p.name === 'AdministratorAccess');

    updateIamUser(user.id, {
      username: newUsername,
      accessType: isFull ? 'Full Access' : 'Managed Access',
      policies: finalPolicies,
    });

    if (activeIdentity === user.username) {
      setActiveIdentity(newUsername);
    }

    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <IAMUserEditView
        user={user}
        isDark={isDark}
        onCancel={() => setIsEditing(false)}
        onFinish={handleFinishEdit}
      />
    );
  }

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header with Back & Edit Buttons */}
      <div className={classNames("flex items-center justify-between pb-3 border-b", isDark ? "border-slate-700/50" : "border-slate-200")}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className={classNames(
              'p-1.5 rounded-lg border transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer',
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
            )}
          >
            <ArrowLeft size={14} />
            Back to Users
          </button>
          <div>
            <h3 className={classNames('text-sm font-bold flex items-center gap-2', isDark ? 'text-slate-100' : 'text-slate-800')}>
              <User size={16} className="text-emerald-400" />
              {user.username}
            </h3>
            <p className={classNames('text-[11px]', isDark ? 'text-slate-400' : 'text-slate-500')}>
              IAM User Summary & Access Management
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow-xs cursor-pointer"
          >
            <Edit3 size={13} />
            Edit Profile
          </button>

          <button
            type="button"
            onClick={() => onSelectActive(user.username)}
            disabled={isActive}
            data-testid={`detail-use-profile-btn-${user.username}`}
            className={classNames(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer',
              isActive
                ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 cursor-default'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
            )}
          >
            {isActive ? (
              <>
                <CheckCircle2 size={13} className="text-emerald-400" />
                <span>Active Context</span>
              </>
            ) : (
              <>
                <UserCheck size={13} />
                <span>Set Active Profile</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onDeleteUser(user.id);
              onBack();
            }}
            className={classNames(
              'p-1.5 rounded-md text-slate-400 hover:text-rose-400 transition-colors cursor-pointer',
              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'
            )}
            title="Delete User"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <IAMUserSummaryCards
        user={user}
        isActive={isActive}
        isDark={isDark}
        formattedDate={formatDateWithSeconds(user.createdAt)}
      />

      <IAMUserPolicyTable
        policies={user.policies || []}
        isDark={isDark}
      />

      <IAMUserRoleBindingsTable
        user={user}
        attachedRoles={attachedRoles}
        isDark={isDark}
        formatDateWithSeconds={formatDateWithSeconds}
        onNavigateToRole={onNavigateToRole}
      />
    </div>
  );
};
