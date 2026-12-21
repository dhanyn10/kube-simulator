import { extractAttachedResources } from '../log/nodeLookup';
import { CommandContext, getNodeData } from '../commandContext';

/**
 * Handles 'kubectl get roles', 'kubectl get rolebindings' and 'kubectl get rb'.
 *
 * Reads every role attached to a canvas node via `data.roles`. For role bindings
 * it prints the simulated `<role>-binding` name, referenced role and subject
 * users; otherwise it prints the role, its owner and assigned IAM users. Logs a
 * hint when no roles exist.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleGetRolesCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+get\s+(roles?|rolebindings?|rb)\b/i.exec(cmd.trim());
  if (!match) return false;

  const attached = extractAttachedResources<any>(ctx.nodes, 'roles');
  const allRoles = attached.map(({ item: r, ownerLabel }) => ({
    name: r.name,
    owner: ownerLabel,
    rules: r.rules || [],
    assignedUsers: r.assignedUsers || [],
  }));

  const resType = match[1].toLowerCase();
  if (resType.startsWith('rolebinding') || resType === 'rb') {
    if (allRoles.length === 0) {
      ctx.addActivityLog('No rolebindings found on the canvas.');
      return true;
    }
    ctx.addActivityLog(`${"NAME".padEnd(30)} ROLE                  SUBJECTS (IAM USERS)             AGE`);
    allRoles.forEach((r) => {
      const bindingName = r.name + '-binding';
      const subjectsStr = r.assignedUsers.length > 0
        ? r.assignedUsers.map((u) => `User/${u}`).join(', ')
        : 'ServiceAccount/default';
      ctx.addActivityLog(`${String(bindingName).padEnd(30)} ${String(r.name).padEnd(21)} ${String(subjectsStr).padEnd(32)} 2m`);
    });
    return true;
  }

  if (allRoles.length === 0) {
    ctx.addActivityLog('No roles found on the canvas.');
    return true;
  }
  ctx.addActivityLog(`${"NAME".padEnd(30)} ATTACHED TO           ASSIGNED IAM USERS     CREATED AT`);
  allRoles.forEach((r) => {
    const usersStr = r.assignedUsers.length > 0 ? r.assignedUsers.join(', ') : '<none>';
    ctx.addActivityLog(`${String(r.name).padEnd(30)} ${String(r.owner).padEnd(21)} ${String(usersStr).padEnd(22)} 2m ago`);
  });
  return true;
};

const handleDescribeRoleDetails = (roleObj: any, targetKind: string, targetName: string, ctx: CommandContext) => {
  if (targetKind.startsWith('rolebinding') || targetKind === 'rb' || targetName.endsWith('-binding')) {
    const bindingName = roleObj.name + '-binding';
    ctx.addActivityLog(`Name:         ${bindingName}`);
    ctx.addActivityLog(`Namespace:    default`);
    ctx.addActivityLog(`RoleRef:      Role/${roleObj.name}`);
    ctx.addActivityLog(`Attached To:  ${roleObj.owner}`);
    ctx.addActivityLog(`Subjects:`);
    if (roleObj.assignedUsers.length === 0) {
      ctx.addActivityLog(`  <none>`);
    } else {
      roleObj.assignedUsers.forEach((u: string) => {
        ctx.addActivityLog(`  Kind: User, Name: ${u}`);
      });
    }
    return;
  }

  ctx.addActivityLog(`Name:               ${roleObj.name}`);
  ctx.addActivityLog(`Namespace:          default`);
  ctx.addActivityLog(`Attached To:        ${roleObj.owner}`);
  ctx.addActivityLog(`Assigned IAM Users: ${roleObj.assignedUsers.length > 0 ? roleObj.assignedUsers.join(', ') : '<none>'}`);
  ctx.addActivityLog(`PolicyRule:`);
  ctx.addActivityLog(`  Resources  Group  Verbs`);
  ctx.addActivityLog(`  ---------  -----  -----`);
  roleObj.rules.forEach((rule: any) => {
    const res = (rule.resources || []).join(', ');
    const grp = (rule.apiGroups || ['']).join(', ') || '""';
    const vrb = (rule.verbs || []).join(', ');
    ctx.addActivityLog(`  ${res.padEnd(10)} ${grp.padEnd(6)} [${vrb}]`);
  });
};

/**
 * Handles 'kubectl describe role|rolebinding|rb [<name>]' commands.
 *
 * Without a name, prints summary blocks for every role (or its generated
 * `<role>-binding` when a binding kind was requested). With a name, matches it
 * case-insensitively against each role's `name`, `id` or `<name>-binding` and
 * prints either the binding's RoleRef/Subjects or the role's policy rules.
 * Logs a NotFound error when nothing matches.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (nodes + logging callback).
 * @returns True if the command matched and was handled; false otherwise.
 */
export const handleDescribeRoleCommand = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const match = /^kubectl\s+describe\s+(rolebindings?|roles?|rb)\b(?:\s+([a-z0-9-]+))?/i.exec(cmd.trim());
  if (!match) return false;

  const targetKind = match[1].toLowerCase();
  const targetName = match[2] ? match[2].toLowerCase() : '';

  const attached = extractAttachedResources<any>(ctx.nodes, 'roles');
  const allRoles = attached.map(({ item: r, ownerLabel }) => ({
    name: r.name,
    owner: ownerLabel,
    rules: r.rules || [],
    assignedUsers: r.assignedUsers || [],
  }));

  if (!targetName) {
    if (allRoles.length === 0) {
      const kindLabel = targetKind.startsWith('rolebinding') || targetKind === 'rb' ? 'rolebindings' : 'roles';
      ctx.addActivityLog(`No ${kindLabel} found on the canvas.`);
      return true;
    }

    if (targetKind.startsWith('rolebinding') || targetKind === 'rb') {
      allRoles.forEach((roleObj) => {
        const bindingName = roleObj.name + '-binding';
        ctx.addActivityLog(`Name:         ${bindingName}`);
        ctx.addActivityLog(`Namespace:    default`);
        ctx.addActivityLog(`RoleRef:      Role/${roleObj.name}`);
        ctx.addActivityLog(`Attached To:  ${roleObj.owner}`);
        const subjectsStr = roleObj.assignedUsers.length > 0
          ? roleObj.assignedUsers.map(u => 'User/' + u).join(', ')
          : 'ServiceAccount/default';
        ctx.addActivityLog(`Subjects:     ${subjectsStr}`);
        ctx.addActivityLog(`---`);
      });
      return true;
    }

    allRoles.forEach((roleObj) => {
      ctx.addActivityLog(`Name:               ${roleObj.name}`);
      ctx.addActivityLog(`Namespace:          default`);
      ctx.addActivityLog(`Attached To:        ${roleObj.owner}`);
      ctx.addActivityLog(`Assigned IAM Users: ${roleObj.assignedUsers.length > 0 ? roleObj.assignedUsers.join(', ') : '<none>'}`);
      ctx.addActivityLog(`---`);
    });
    return true;
  }

  let foundRole: { name: string; owner: string; rules: any[]; assignedUsers: string[] } | null = null;

  ctx.nodes.forEach((n) => {
    if (Array.isArray(n.data?.roles)) {
      n.data.roles.forEach((r: any) => {
        const isRoleMatch = r.name.toLowerCase() === targetName || r.id?.toLowerCase() === targetName;
        const isBindingMatch = (r.name.toLowerCase() + '-binding') === targetName;
        if (isRoleMatch || isBindingMatch) {
          foundRole = { name: r.name, owner: getNodeData(n).label || n.id, rules: r.rules || [], assignedUsers: r.assignedUsers || [] };
        }
      });
    }
  });

  if (foundRole) {
    handleDescribeRoleDetails(foundRole, targetKind, targetName, ctx);
  } else {
    const kindLabel = targetKind.startsWith('rolebinding') || targetKind === 'rb' ? 'rolebinding' : 'role';
    ctx.addActivityLog(`Error from server (NotFound): ${kindLabel} "${targetName}" not found`);
  }
  return true;
};
