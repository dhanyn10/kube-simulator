import React from 'react';
import { Search } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { KubeIAMPolicy } from '@/types';
import { DEFAULT_POLICIES } from './useKubeIamWizard';
import { getPolicyRowClass } from './kubeIamHelpers';

export interface IAMStep1DetailsProps {
  readonly username: string;
  readonly usernameError: string;
  readonly colorMode: string;
  readonly onUsernameChange: (value: string) => void;
}

/**
 * Step 1 of the IAM wizard: username input + validation message.
 */
export const IAMStep1Details: React.FC<IAMStep1DetailsProps> = ({
  username,
  usernameError,
  colorMode,
  onUsernameChange,
}) => {
  const isDark = colorMode === 'dark';

  return (
    <div className="space-y-4">
      <div>
        <h4 className={classNames('text-sm font-semibold', isDark ? 'text-slate-200' : 'text-slate-800')}>
          User Details
        </h4>
        <p className={classNames('text-xs mt-0.5', isDark ? 'text-slate-400' : 'text-slate-500')}>
          Create a new user identity to grant access to cluster resources.
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="kube-iam-username" className={classNames('text-xs font-medium block', isDark ? 'text-slate-300' : 'text-slate-700')}>
          User name <span className="text-rose-400">*</span>
        </label>
        <input
          id="kube-iam-username"
          type="text"
          placeholder="e.g. dev-cluster-admin"
          value={username}
          onChange={(e) => onUsernameChange(e.target.value)}
          className={classNames(
            'w-full px-3 py-2 text-xs rounded-md border outline-none transition-colors',
            usernameError ? 'border-rose-500 focus:border-rose-500' : 'focus:border-emerald-500',
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-600'
              : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400'
          )}
        />
        {usernameError && (
          <p className="text-[11px] text-rose-400 font-medium">{usernameError}</p>
        )}
      </div>
    </div>
  );
};

export interface IAMStep2PermissionsProps {
  readonly username: string;
  readonly selectedPolicies: readonly string[];
  readonly policySearch: string;
  readonly filteredPolicies: readonly KubeIAMPolicy[];
  readonly isAdminSelected: boolean;
  readonly isOtherSelected: boolean;
  readonly colorMode: string;
  readonly onPolicySearchChange: (value: string) => void;
  readonly onTogglePolicy: (policyName: string) => void;
}

/**
 * Step 2 of the IAM wizard: admin toggle + policy selection list.
 */
export const IAMStep2Permissions: React.FC<IAMStep2PermissionsProps> = ({
  username,
  selectedPolicies,
  policySearch,
  filteredPolicies,
  isAdminSelected,
  isOtherSelected,
  colorMode,
  onPolicySearchChange,
  onTogglePolicy,
}) => {
  const isDark = colorMode === 'dark';

  return (
    <div className="space-y-4">
      <div>
        <h4 className={classNames('text-sm font-semibold', isDark ? 'text-slate-200' : 'text-slate-800')}>
          Set Permissions
        </h4>
        <p className={classNames('text-xs mt-0.5', isDark ? 'text-slate-400' : 'text-slate-500')}>
          Select permission policies to attach to user <span className="text-emerald-400 font-semibold">{username}</span>.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className={classNames('text-xs font-semibold', isDark ? 'text-slate-300' : 'text-slate-700')}>
            Permissions Policies ({selectedPolicies.length} selected)
          </span>
          <div className="relative w-48">
            <Search size={12} className={classNames('absolute left-2 top-1/2 -translate-y-1/2', isDark ? 'text-slate-500' : 'text-slate-400')} />
            <input
              type="text"
              placeholder="Search policies..."
              value={policySearch}
              onChange={(e) => onPolicySearchChange(e.target.value)}
              className={classNames(
                'w-full pl-6 pr-2 py-1 text-[11px] rounded border outline-none',
                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
              )}
            />
          </div>
        </div>

        <div className={classNames('border rounded-md overflow-hidden max-h-60 overflow-y-auto', isDark ? 'border-slate-700/80 bg-slate-900/50' : 'border-slate-200 bg-white')}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={classNames('text-[10px] font-semibold uppercase tracking-wider border-b', isDark ? 'bg-slate-800/80 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500')}>
                <th className="py-1.5 px-3 w-8"></th>
                <th className="py-1.5 px-3">Policy Name</th>
                <th className="py-1.5 px-3 w-20">Type</th>
                <th className="py-1.5 px-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/30">
              {filteredPolicies.map((p) => {
                const isSelected = selectedPolicies.includes(p.name);
                const isDisabled = p.name === 'AdministratorAccess'
                  ? isOtherSelected
                  : isAdminSelected;

                return (
                  <tr
                    key={p.name}
                    onClick={() => {
                      if (!isDisabled) onTogglePolicy(p.name);
                    }}
                    className={classNames('text-xs transition-colors cursor-pointer', getPolicyRowClass(isSelected, isDark))}
                  >
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isDisabled}
                        onChange={() => {}}
                        className="rounded accent-emerald-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-30"
                      />
                    </td>
                    <td className="py-2 px-3 font-semibold text-emerald-400">
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => onTogglePolicy(p.name)}
                        className="font-semibold text-emerald-400 hover:underline cursor-pointer disabled:cursor-not-allowed disabled:no-underline"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <span className={classNames('px-1.5 py-0.5 rounded text-[10px] font-medium border', isDark ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500')}>
                        {p.type}
                      </span>
                    </td>
                    <td className={classNames('py-2 px-3 text-[11px]', isDark ? 'text-slate-400' : 'text-slate-500')}>
                      {p.description}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export interface IAMStep3ReviewProps {
  readonly username: string;
  readonly computedAccessType: string;
  readonly selectedPolicies: readonly string[];
  readonly colorMode: string;
  readonly isEditMode?: boolean;
}

/**
 * Step 3 of the IAM wizard: review of chosen access type + policies.
 */
export const IAMStep3Review: React.FC<IAMStep3ReviewProps> = ({
  username,
  computedAccessType,
  selectedPolicies,
  colorMode,
  isEditMode = false,
}) => {
  const isDark = colorMode === 'dark';
  const finalPolicies = DEFAULT_POLICIES.filter((p) => selectedPolicies.includes(p.name));

  return (
    <div className="space-y-4">
      <div>
        <h4 className={classNames('text-sm font-semibold', isDark ? 'text-slate-200' : 'text-slate-800')}>
          {isEditMode ? 'Review & Update' : 'Review & Create'}
        </h4>
        <p className={classNames('text-xs mt-0.5', isDark ? 'text-slate-400' : 'text-slate-500')}>
          {isEditMode
            ? 'Review updated specifications before saving changes to the Kube IAM user.'
            : 'Review user specifications before creating the Kube IAM user.'}
        </p>
      </div>

      <div className={classNames('p-4 rounded-lg border space-y-3', isDark ? 'bg-slate-900/60 border-slate-700' : 'bg-slate-50 border-slate-200')}>
        <div className={classNames("flex justify-between items-center pb-2 border-b", isDark ? "border-slate-700/40" : "border-slate-200")}>
          <span className={classNames('text-xs font-medium', isDark ? 'text-slate-400' : 'text-slate-500')}>User Name</span>
          <span className={classNames('text-xs font-semibold', isDark ? 'text-slate-200' : 'text-slate-800')}>{username}</span>
        </div>

        <div className={classNames("flex justify-between items-center pb-2 border-b", isDark ? "border-slate-700/40" : "border-slate-200")}>
          <span className={classNames('text-xs font-medium', isDark ? 'text-slate-400' : 'text-slate-500')}>Access Type</span>
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{computedAccessType}</span>
        </div>

        <div>
          <span className={classNames('text-xs font-medium block mb-1.5', isDark ? 'text-slate-400' : 'text-slate-500')}>
            Attached Policies ({selectedPolicies.length})
          </span>
          <div className="space-y-1">
            {finalPolicies.map((p) => (
              <div key={p.name} className={classNames('p-2 rounded border flex items-center justify-between text-xs', isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200')}>
                <div>
                  <span className="font-semibold text-emerald-400">{p.name}</span>
                  <p className={classNames('text-[10px]', isDark ? 'text-slate-400' : 'text-slate-500')}>{p.description}</p>
                </div>
                <span className={classNames('text-[10px] badge-chip', isDark ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500')}>
                  {p.type}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
