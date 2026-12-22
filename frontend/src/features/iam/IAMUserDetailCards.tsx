import React from 'react';
import { UserCheck, Clock, Shield } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { KubeIAMPolicy, KubeIAMUser } from '@/types';
import { getLastUsedActivityClass, type AttachedRoleInfo } from './kubeIamHelpers';

export interface IAMUserSummaryCardsProps {
  readonly user: KubeIAMUser;
  readonly isActive: boolean;
  readonly isDark: boolean;
  readonly formattedDate: string;
}

/**
 * Summary cards for IAM user detail (name, email, status, created date).
 */
export const IAMUserSummaryCards: React.FC<IAMUserSummaryCardsProps> = ({
  user,
  isActive,
  isDark,
  formattedDate,
}) => (
  <div className="grid grid-cols-3 gap-3">
    <div className={classNames('p-3 rounded-lg border space-y-1', isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200')}>
      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center gap-1">
        <Shield size={12} className="text-emerald-400" />
        Access Type
      </span>
      <p className="text-xs font-semibold text-emerald-400">{user.accessType}</p>
    </div>

    <div className={classNames('p-3 rounded-lg border space-y-1', isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200')}>
      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center gap-1">
        <Clock size={12} className="text-indigo-400" />
        Created At
      </span>
      <p className={classNames('text-[11px] font-semibold font-mono', isDark ? 'text-slate-200' : 'text-slate-800')}>
        {formattedDate}
      </p>
    </div>

    <div className={classNames('p-3 rounded-lg border space-y-1', isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200')}>
      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center gap-1">
        <UserCheck size={12} className="text-purple-400" />
        Last Used Activity
      </span>
      <p className={classNames('text-xs font-semibold', getLastUsedActivityClass(isActive, isDark))}>
        {isActive ? 'Active Session' : 'Never / Inactive'}
      </p>
    </div>
  </div>
);

export interface IAMUserPolicyTableProps {
  readonly policies: readonly KubeIAMPolicy[];
  readonly isDark: boolean;
}

/**
 * Table listing IAM policies attached to a user.
 */
export const IAMUserPolicyTable: React.FC<IAMUserPolicyTableProps> = ({ policies, isDark }) => (
  <div className="space-y-2">
    <span className={classNames('text-xs font-semibold block', isDark ? 'text-slate-300' : 'text-slate-700')}>
      Attached IAM Policies ({policies.length})
    </span>
    <div className={classNames('border rounded-lg overflow-hidden', isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-200 bg-white')}>
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className={classNames('text-[10px] font-semibold uppercase tracking-wider border-b', isDark ? 'bg-slate-800/80 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500')}>
            <th className="py-2 px-3">Policy Name</th>
            <th className="py-2 px-3">Type</th>
            <th className="py-2 px-3">Description</th>
          </tr>
        </thead>
        <tbody className={classNames("divide-y", isDark ? "divide-slate-800/40" : "divide-slate-100")}>
          {policies.map((p) => (
            <tr key={p.name} className="text-xs">
              <td className="py-2 px-3 font-semibold text-emerald-500 dark:text-emerald-400">{p.name}</td>
              <td className="py-2 px-3">
                <span className={classNames('px-1.5 py-0.5 rounded text-[10px] font-medium border', isDark ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500')}>
                  {p.type}
                </span>
              </td>
              <td className={classNames('py-2 px-3 text-[11px]', isDark ? 'text-slate-400' : 'text-slate-500')}>
                {p.description || 'Standard IAM Policy'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export interface IAMUserRoleBindingsTableProps {
  readonly user: KubeIAMUser;
  readonly attachedRoles: readonly AttachedRoleInfo[];
  readonly isDark: boolean;
  readonly formatDateWithSeconds: (ts?: number) => string;
  readonly onNavigateToRole: (nodeId: string, nodeLabel: string) => void;
}

/**
 * Table listing the IAM role bindings assigned to a user.
 */
export const IAMUserRoleBindingsTable: React.FC<IAMUserRoleBindingsTableProps> = ({
  user,
  attachedRoles,
  isDark,
  formatDateWithSeconds: formatTs,
  onNavigateToRole,
}) => (
  <div className="space-y-2">
    <span className={classNames('text-xs font-semibold block', isDark ? 'text-slate-300' : 'text-slate-700')}>
      RoleBindings / Canvas Resource Assignments ({attachedRoles.length})
    </span>
    {attachedRoles.length === 0 ? (
      <div className={classNames('p-3 rounded-lg border text-xs text-center', isDark ? 'bg-slate-900/40 border-slate-800 text-slate-500' : 'bg-slate-50 border-slate-200 text-slate-500')}>
        No specific RoleBindings assigned on the canvas.
      </div>
    ) : (
      <div className={classNames('border rounded-lg overflow-hidden', isDark ? 'border-slate-800 bg-slate-900/40' : 'border-slate-200 bg-white')}>
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className={classNames('text-[10px] font-semibold uppercase tracking-wider border-b font-sans', isDark ? 'bg-slate-800/80 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500')}>
              <th className="py-2 px-3">Binding ID</th>
              <th className="py-2 px-3">IAM Profile</th>
              <th className="py-2 px-3">Target Element</th>
              <th className="py-2 px-3">Role Ref</th>
              <th className="py-2 px-3">Created At</th>
            </tr>
          </thead>
          <tbody className={classNames("divide-y", isDark ? "divide-slate-800/40" : "divide-slate-100")}>
            {attachedRoles.map((r) => {
              const bindingId = `${r.roleName}-rb-${r.nodeId.split('-')[0]}`;
              const createdDate = formatTs(r.createdAt);
              return (
                <tr
                  key={`${r.nodeId}-${r.roleId}`}
                  onClick={() => onNavigateToRole(r.nodeId, r.nodeLabel)}
                  className={classNames(
                    'transition-colors cursor-pointer',
                    isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50'
                  )}
                >
                  <td className={classNames("py-2 px-3 text-[11px] font-mono", isDark ? "text-slate-400" : "text-slate-500")}>
                    <button
                      type="button"
                      onClick={() => onNavigateToRole(r.nodeId, r.nodeLabel)}
                      className="text-left font-mono hover:text-emerald-500 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {bindingId}
                    </button>
                  </td>
                  <td className="py-2 px-3 font-sans font-semibold text-emerald-600 dark:text-emerald-400">{user.username}</td>
                  <td className="py-2 px-3 font-sans">
                    <span className={classNames("font-semibold", isDark ? "text-slate-200" : "text-slate-800")}>{r.nodeLabel}</span>
                    {r.nodeType && (
                      <span className="text-[10px] text-slate-500 ml-1">({r.nodeType})</span>
                    )}
                  </td>
                  <td className="py-2 px-3">
                    <span className={classNames(
                      "px-2 py-0.5 rounded text-[10px] font-medium border",
                      isDark
                        ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300"
                        : "bg-indigo-50 border-indigo-200 text-indigo-700"
                    )}>
                      {r.roleName}
                    </span>
                  </td>
                  <td className={classNames("py-2 px-3 text-[11px] font-mono", isDark ? "text-slate-400" : "text-slate-500")}>{createdDate}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
  </div>
);
