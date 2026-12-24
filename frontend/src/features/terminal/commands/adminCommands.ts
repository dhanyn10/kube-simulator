import { CommandContext } from '../commandContext';
import { APP_VERSION, getNextMinorVersion } from '@/constants/config';
import { stripVersionPrefix, splitTokens } from '@/lib/utils';

const processAdminPasswordEntry = (cmd: string, ctx: CommandContext): boolean => {
  const enteredPassword = cmd.trim();
  const validPasswords = ['kubesim123', 'admin', 'admin123'];
  if (validPasswords.includes(enteredPassword)) {
    ctx.addActivityLog(`[Secret Mode Unlocked!] Admin privileges authenticated.`);
    ctx.addActivityLog(`Type "help" to view all available commands including secret CLI tools.`);
    ctx.setStoreState({ isAdminAuthenticated: true, isAwaitingAdminPassword: false });
  } else {
    ctx.addActivityLog(`[Access Denied] Incorrect password.`);
    ctx.setStoreState({ isAwaitingAdminPassword: false });
  }
  return true;
};

const compareVersions = (v1: string, v2: string): number => {
  const clean1 = stripVersionPrefix(v1).split('-');
  const clean2 = stripVersionPrefix(v2).split('-');
  const p1 = clean1[0].split('.').map(n => Number.parseInt(n, 10) || 0);
  const p2 = clean2[0].split('.').map(n => Number.parseInt(n, 10) || 0);

  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const val1 = p1[i] || 0;
    const val2 = p2[i] || 0;
    if (val1 > val2) return 1;
    if (val1 < val2) return -1;
  }
  return 0;
};

const processVersionUpdateCmd = (parts: string[], store: any, ctx: CommandContext): boolean => {
  const currentVersion = store.simulatedCurrentVersion || store.appVersion || APP_VERSION;
  const defaultTarget = getNextMinorVersion(currentVersion);
  const targetVersion = stripVersionPrefix(parts[3] || defaultTarget);

  if (compareVersions(targetVersion, currentVersion) <= 0) {
    ctx.addActivityLog(`[Dev-Mode Warning] Target update version (v${targetVersion}) cannot be equal or lower than current version (v${currentVersion}). Please reinstall application if you need to use previous version.`);
    ctx.addActivityLog(`Update simulation cancelled.`);
    return true;
  }

  const releaseUrl = 'https://github.com/dhanyn10/kube-simulator/releases';
  store.setSimulatedUpdateInfo({ latestVersion: targetVersion, releaseUrl });
  ctx.addActivityLog(`[Dev-Mode Activated] Simulated New Version v${targetVersion} Available!`);
  ctx.addActivityLog(`Check the top-right MenuBar for the new Update button.`);
  return true;
};

const processVersionCurrentCmd = (parts: string[], store: any, ctx: CommandContext): boolean => {
  const targetVersion = parts[3] ? stripVersionPrefix(parts[3]) : null;
  const currentAssumed = store.simulatedCurrentVersion || store.appVersion || APP_VERSION;

  if (!targetVersion) {
    ctx.addActivityLog(`[Dev-Mode Status] Current assumed version: v${currentAssumed}`);
    return true;
  }

  const updateInfo = store.simulatedUpdateInfo;
  if (updateInfo && compareVersions(updateInfo.latestVersion, targetVersion) <= 0) {
    store.setSimulatedUpdateInfo(null);
  }

  store.setSimulatedCurrentVersion(targetVersion);
  ctx.addActivityLog(`[Dev-Mode Activated] Current version set to v${targetVersion}.`);
  return true;
};

const processAdminCommands = (cmd: string, cmdLower: string, ctx: CommandContext): boolean => {
  const store = ctx.getStoreState();
  const parts = splitTokens(cmd);

  if (cmdLower === 'try version update' || cmdLower.startsWith('try version update ')) {
    return processVersionUpdateCmd(parts, store, ctx);
  }

  if (cmdLower === 'try version current' || cmdLower.startsWith('try version current ')) {
    return processVersionCurrentCmd(parts, store, ctx);
  }

  if (cmdLower === 'try version clear') {
    store.setSimulatedCurrentVersion(null);
    ctx.addActivityLog(`[Dev-Mode Deactivated] Cleared simulated current version.`);
    return true;
  }

  if (['try clear', 'try update clear', 'noupdate'].includes(cmdLower)) {
    store.setSimulatedUpdateInfo(null);
    store.setSimulatedCurrentVersion(null);
    ctx.addActivityLog(`[Dev-Mode Deactivated] Cleared all simulated version settings.`);
    return true;
  }

  if (cmdLower === 'try status') {
    const updateInfo = store.simulatedUpdateInfo;
    const currentVer = store.simulatedCurrentVersion || store.appVersion || APP_VERSION;
    const updateText = updateInfo ? 'v' + updateInfo.latestVersion : 'None';
    ctx.addActivityLog(`[Dev-Mode Status] Authenticated: true | Current Version: v${currentVer} | Simulated Update: ${updateText}`);
    return true;
  }

  ctx.addActivityLog(`Unknown command. Available admin commands: try version update <version>, try version current <version>, try version clear, try clear, try status, exit/logout`);
  return true;
};

/**
 * Handles the admin / "secret mode" command family.
 *
 * Covers password entry while a password is pending, `kubesim admin` to start
 * authentication, `exit`/`logout` to end an authenticated session, and the
 * `try ...` simulation commands (dispatched to `processAdminCommands`). While
 * authenticated, all standard kubectl commands are blocked except `help`.
 *
 * @param cmd - Raw input command string.
 * @param ctx - Command execution context (store accessors + logging).
 * @returns True if the command was consumed by admin handling; false when the
 *   command should fall through to regular command handling.
 */
export const handleAdminCommands = (
  cmd: string,
  ctx: CommandContext
): boolean => {
  const store = ctx.getStoreState();
  const isAdminAuth = store.isAdminAuthenticated;

  if (store.isAwaitingAdminPassword) {
    return processAdminPasswordEntry(cmd, ctx);
  }

  const cmdLower = cmd.trim().toLowerCase();

  if (cmdLower === 'kubesim admin') {
    if (isAdminAuth) {
      ctx.addActivityLog(`[Admin] Already authenticated in admin mode.`);
    } else {
      ctx.addActivityLog(`[Admin Authentication] Please enter admin password:`);
      ctx.setStoreState({ isAwaitingAdminPassword: true });
    }
    return true;
  }

  if (['exit', 'logout', 'admin logout'].includes(cmdLower) && isAdminAuth) {
    ctx.setStoreState({ isAdminAuthenticated: false });
    ctx.addActivityLog(`[Admin Session Closed] Logged out from admin mode. Returned to standard Kubernetes CLI mode.`);
    return true;
  }

  if (cmdLower.startsWith('try ')) {
    if (!isAdminAuth) {
      ctx.addActivityLog(`[Warning] Admin mode is inactive. Standard Kubernetes CLI tools cannot execute try commands.`);
      ctx.addActivityLog(`Please authenticate first via "kubesim admin".`);
      return true;
    }
    return processAdminCommands(cmd, cmdLower, ctx);
  }

  if (isAdminAuth) {
    if (cmdLower === 'help') {
      return false;
    }
    ctx.addActivityLog(`[Warning] You are currently in Admin Mode. Standard Kubernetes user commands are disabled.`);
    ctx.addActivityLog(`Type "logout" or "exit" to leave Admin Mode and return to standard CLI.`);
    return true;
  }

  return false;
};
