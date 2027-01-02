import type { Node } from '@xyflow/react';
import { K8sRoleItem } from '@/types';
import type { ProfileDetailColumn } from '@/features/workload/recordedProfileListModel';

/**
 * Computes border and ring styling for input container based on focus/active state and theme mode.
 *
 * @param isActive whether input component is active or focused
 * @param colorMode current theme mode ('dark' | 'light')
 * @returns CSS class string
 */
export function getContainerFocusBorderClass(isActive: boolean, colorMode: string): string {
  const isDark = colorMode === 'dark';
  if (isActive) {
    return isDark ? 'ring-2 ring-slate-400 border-slate-400' : 'ring-2 ring-slate-800 border-slate-800';
  }
  return isDark ? 'border-slate-700' : 'border-slate-300';
}

export const ROLE_DETAIL_COLUMNS: ProfileDetailColumn[] = [
  {
    key: 'scope',
    label: 'Scope',
    render: (row) => (row.rawItem as K8sRoleItem).roleKind || 'Role',
  },
  {
    key: 'rules',
    label: 'Rules',
    render: (row) => {
      const count = (row.rawItem as K8sRoleItem).rules?.length || 0;
      return `${count} rule${count === 1 ? '' : 's'}`;
    },
  },
  {
    key: 'subjects',
    label: 'Subjects',
    render: (row) => {
      const users = (row.rawItem as K8sRoleItem).assignedUsers;
      return users?.length ? users.join(', ') : '-';
    },
  },
];

export const getRoleScopeButtonClass = (selected: boolean, colorMode: string): string => {
  if (selected) return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50';
  return colorMode === 'dark'
    ? 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
    : 'bg-slate-50 border-slate-300 text-slate-600 hover:text-slate-900';
};

const isRelevantRoleTarget = (node: Node | undefined, nodes: Node[]): boolean => {
  if (!node || node.type === 'Namespace') return false;
  if (node.type !== 'Pod') return true;
  const parentId = node.parentId || node.data?.parentId;
  if (!parentId) return true;
  const parent = nodes.find((candidate) => candidate.id === String(parentId));
  return !parent || parent.type === 'Namespace';
};

export const resolveAttachTargetNode = (
  targetNodeId: string | null,
  nodes: Node[],
  configuringNodeId: string | null,
): Node | undefined => {
  const explicitNode = targetNodeId ? nodes.find((node) => node.id === targetNodeId) : undefined;
  if (explicitNode) return explicitNode;
  const candidates = nodes.filter((node) => node.selected || node.id === configuringNodeId);
  return candidates.find((node) => isRelevantRoleTarget(node, nodes));
};

export const getRoleModalTitle = (
  isListView: boolean,
  hasExistingRole: boolean,
): string => {
  if (isListView) return 'Role List';
  if (hasExistingRole) return 'Edit Role & RoleBinding';
  return 'Attach RBAC Role & RoleBinding';
};

export const getRoleModalSubtitle = (
  isListView: boolean,
  targetLabel?: string,
): string => {
  if (isListView) return 'Manage reusable Role profiles across canvases';
  if (targetLabel) return `Target card: ${targetLabel}`;
  return 'Configure Role Permissions & RoleBinding Assignments';
};

export const getRoleListEmptyText = (canCreateRole: boolean): string =>
  canCreateRole
    ? 'No recorded Role profiles yet. Click "+ New Role" to create one.'
    : 'No recorded Role profiles yet.';
