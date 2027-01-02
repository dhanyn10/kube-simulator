import { useState, useEffect, useRef, useCallback } from 'react';
import { K8sRoleItem, K8sRoleRule } from '@/types';
import { useFlowStore } from '@/store';
import { sanitizeSlug } from '@/lib/utils';
import { hasNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  DEFAULT_VERBS,
  deriveApiGroupsFromResources,
  deriveResourcesFromTargetNode,
  isUserAvailableForRole,
  isUserFullAccess,
} from './roleModalAccessHelpers';

export {
  COMMON_SUGGESTIONS,
  DEFAULT_VERBS,
  deriveApiGroupsFromResources,
  deriveDeploymentResources,
  collectNamespaceChildResources,
  deriveNamespaceResources,
  deriveResourcesFromTargetNode,
  isUserFullAccess,
  checkPolicyResourceMatch,
  isUserAvailableForRole,
} from './roleModalAccessHelpers';

interface UseRoleModalParams {
  readonly isOpen: boolean;
  readonly targetNodeId: string | null;
  readonly initialRole?: K8sRoleItem | null;
  readonly onClose: () => void;
  readonly onSave: (roleItem: K8sRoleItem) => void;
}

/**
 * Hook that manages the role editor modal: role name, permission rules, and IAM user
 * assignments, including user search, dropdown behavior, and save handling.
 *
 * @param params - Hook configuration.
 * @param params.isOpen - Whether the modal is open; used to reinitialize the form.
 * @param params.targetNodeId - Id of the targeted canvas node, used to derive default rules.
 * @param params.initialRole - Existing role to edit; when omitted a new role is generated.
 * @param params.onClose - Callback invoked to close the modal.
 * @param params.onSave - Callback invoked with the assembled role item on save.
 * @returns An object with the draft role state (name, rules, assigned users), derived
 * available/filtered users, and handlers for adding/removing rules, updating rule tags,
 * toggling user assignment, opening the IAM modal, and saving.
 * @remarks When opening, full-access users are always assigned and cannot be unassigned;
 * editing rules for `resources` automatically recomputes the `apiGroups`.
 */
export function useRoleModal({
  isOpen,
  targetNodeId,
  initialRole,
  onClose,
  onSave,
}: UseRoleModalParams) {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const iamUsers = useFlowStore((state) => state.iamUsers);
  const setKubeIamModalOpen = useFlowStore((state) => state.setKubeIamModalOpen);

  const [roleName, setRoleName] = useState<string>('app-reader-role');
  const [roleKind, setRoleKind] = useState<'Role' | 'ClusterRole'>('ClusterRole');
  const [editingItemId, setEditingItemId] = useState<string | undefined>(undefined);
  const [assignedUsers, setAssignedUsers] = useState<string[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState<boolean>(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const [rules, setRules] = useState<K8sRoleRule[]>([
    {
      apiGroups: ['apps', ''],
      resources: ['deployments', 'pods'],
      verbs: [...DEFAULT_VERBS],
    },
  ]);

  const targetNode = nodes.find((n) => n.id === targetNodeId);

  const loadRole = useCallback((role: K8sRoleItem | null | undefined) => {
    const fullAccessUsernames = iamUsers
      .filter(isUserFullAccess)
      .map((u) => u.username);

    const defaultRoleKind: 'Role' | 'ClusterRole' = hasNodeNamespace(targetNode, nodes) ? 'Role' : 'ClusterRole';

    if (role) {
      setEditingItemId(role.id);
      setRoleName(role.name || 'app-reader-role');
      setRoleKind(role.roleKind || defaultRoleKind);
      const initialUsers = role.assignedUsers || [];
      const combined = Array.from(new Set([...initialUsers, ...fullAccessUsernames]));
      setAssignedUsers(combined);
      setRules(role.rules && role.rules.length > 0 ? role.rules : [
        { apiGroups: [''], resources: ['pods'], verbs: ['get', 'list'] }
      ]);
    } else {
      setEditingItemId(undefined);
      setRoleKind(defaultRoleKind);
      setAssignedUsers(fullAccessUsernames);
      const derivedResources = deriveResourcesFromTargetNode(targetNode, nodes);
      const derivedApiGroups = deriveApiGroupsFromResources(derivedResources);

      const randomSuffix = crypto.randomUUID().split('-')[0];
      setRoleName(`role-${randomSuffix}`);
      setRules([
        {
          apiGroups: derivedApiGroups,
          resources: derivedResources,
          verbs: ['get', 'list', 'watch'],
        },
      ]);
    }
  }, [iamUsers, targetNode, nodes]);

  useEffect(() => {
    if (!isOpen) return;
    loadRole(initialRole);
    setUserSearchQuery('');
    setIsUserDropdownOpen(false);
  }, [initialRole, isOpen, targetNodeId, loadRole]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target as globalThis.Node)) {
        setIsUserDropdownOpen(false);
      }
    };
    if (isUserDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isUserDropdownOpen]);

  const availableUsers = iamUsers.filter((user) => isUserAvailableForRole(user, targetNode, rules));

  const filteredAvailableUsers = availableUsers.filter((user) => {
    if (!userSearchQuery.trim()) return true;
    const normalizedQuery = userSearchQuery.toLowerCase().trim();
    const matchUsername = user.username.toLowerCase().includes(normalizedQuery);
    const matchType = user.accessType.toLowerCase().includes(normalizedQuery);
    const matchPolicy = user.policies.some((policy) => policy.name.toLowerCase().includes(normalizedQuery));
    return matchUsername || matchType || matchPolicy;
  });

  const handleAddRule = () => {
    setRules((prev) => [
      ...prev,
      { apiGroups: [''], resources: ['pods'], verbs: ['get', 'list'] },
    ]);
  };

  const handleRemoveRule = (index: number) => {
    setRules((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateRuleTags = (
    ruleIndex: number,
    field: 'apiGroups' | 'resources' | 'verbs',
    newTags: string[]
  ) => {
    setRules((prev) =>
      prev.map((rule, idx) => {
        if (idx !== ruleIndex) return rule;
        const updated = { ...rule, [field]: newTags };
        if (field === 'resources') {
          updated.apiGroups = deriveApiGroupsFromResources(newTags);
        }
        return updated;
      })
    );
  };

  const toggleUserAssignment = (username: string) => {
    const targetUser = iamUsers.find((u) => u.username === username);
    if (targetUser && isUserFullAccess(targetUser)) {
      return;
    }
    setAssignedUsers((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username]
    );
  };

  const handleOpenIamModal = () => {
    onClose();
    setKubeIamModalOpen(true);
  };

  const handleSave = () => {
    const roleItem: K8sRoleItem = {
      id: editingItemId || initialRole?.id || `role-${Date.now()}-${crypto.randomUUID().split('-')[0]}`,
      name: sanitizeSlug(roleName) || 'unnamed-role',
      roleKind,
      rules: rules.length > 0 ? rules : [{ apiGroups: [''], resources: ['*'], verbs: ['*'] }],
      assignedUsers,
      createdAt: initialRole?.createdAt || Date.now(),
    };
    onSave(roleItem);
    onClose();
  };

  return {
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
  };
}
