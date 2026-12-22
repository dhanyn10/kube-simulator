import type { Node } from '@xyflow/react';

/**
 * Removes assigned username from a role's assignedUsers array.
 *
 * @param role Target K8s role item
 * @param username Username to remove
 * @returns Updated K8s role item
 */
export const removeUserFromRole = (role: any, username: string): any => {
  if (!role.assignedUsers) return role;
  return {
    ...role,
    assignedUsers: role.assignedUsers.filter((u: string) => u !== username),
  };
};

/**
 * Purges deleted IAM user from roles across all canvas nodes.
 *
 * @param nodes Canvas nodes
 * @param username Deleted username
 * @returns Updated nodes array
 */
export const purgeUserFromNodes = (nodes: Node[], username: string): Node[] => {
  return nodes.map((node) => {
    if (!node.data?.roles || !Array.isArray(node.data.roles)) return node;
    const cleanedRoles = (node.data.roles as any[]).map((role) => removeUserFromRole(role, username));
    return {
      ...node,
      data: {
        ...node.data,
        roles: cleanedRoles,
      },
    };
  });
};

/**
 * Renames user in node's attached roles.
 *
 * @param node Canvas node
 * @param oldName Old username
 * @param newName New username
 * @returns Updated canvas node
 */
export const renameUserInNodeRoles = (node: Node, oldName: string, newName: string): Node => {
  if (!Array.isArray(node.data?.roles)) return node;
  const updatedRoles = node.data.roles.map((role: any) => ({
    ...role,
    assignedUsers: role.assignedUsers?.map((uname: string) => (uname === oldName ? newName : uname)),
  }));
  return { ...node, data: { ...node.data, roles: updatedRoles } };
};
