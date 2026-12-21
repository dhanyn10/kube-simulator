import { Node } from '@xyflow/react';
import { CommandContext } from '../commandContext';
import type { CommandHistoryEntry } from '@/types';
import { findNodeByTargetName } from '../log/nodeLookup';
import { APP_VERSION, getNextMinorVersion } from '@/constants/config';

/**
 * Sanitizes resource prefixes (e.g. 'pod/', 'deployment/', 'deploy/') from target log command resource strings.
 *
 * @param rawName - Raw resource target string.
 * @returns Cleaned resource target name.
 */
const cleanLogTargetName = (rawName: string): string => {
  const name = rawName.toLowerCase();
  if (name.startsWith('pod/')) return name.substring(4);
  if (name.startsWith('deployment/')) return name.substring(11);
  if (name.startsWith('deploy/')) return name.substring(7);
  return name;
};

/**
 * Handles 'kubectl logs <resource>' commands, switching the console output stream tab to live stdout logs.
 *
 * @param cmd - Raw input command string.
 * @param addActivityLog - Function callback to append log lines.
 * @param nodes - Array of active canvas nodes.
 * @param setTerminalSelectedResourceId - Callback to select target node ID for log streaming.
 * @param setTerminalActiveTab - Callback to switch terminal active tab view.
 * @returns True if command was matched and processed; false otherwise.
 */
export const handleLogsCommand = (
  cmd: string,
  addActivityLog: (line: string) => void,
  nodes: Node[],
  setTerminalSelectedResourceId: (id: string | null) => void,
  setTerminalActiveTab: (tab: 'activity' | 'logs') => void
): boolean => {
  const logsMatch = /^kubectl\s+logs\s+([-a-z0-9/]+)/i.exec(cmd);
  if (!logsMatch) return false;

  const targetName = cleanLogTargetName(logsMatch[1]);
  const foundNode = findNodeByTargetName(nodes, targetName, ['Pod', 'Deployment', 'ReplicaSet']);

  if (foundNode) {
    setTerminalSelectedResourceId(foundNode.id);
    setTerminalActiveTab('logs');
    addActivityLog(`Switched console output stream to logs for resource: ${foundNode.type.toLowerCase()}/${targetName}`);
  } else {
    addActivityLog(`Error from server (NotFound): resource "${targetName}" not found`);
  }
  return true;
};

/**
 * Handles the 'history' command by outputting past CLI execution commands with timestamps.
 *
 * @param cmdLower - Normalized lowercase command string.
 * @param historyEntries - Array of recorded command history entries.
 * @param addActivityLog - Function callback to append log lines.
 * @returns True if command was matched and handled; false otherwise.
 */
export const handleHistoryCommand = (
  cmdLower: string,
  historyEntries: CommandHistoryEntry[],
  addActivityLog: (line: string) => void
): boolean => {
  if (cmdLower !== 'history') return false;
  if (historyEntries.length === 0) {
    addActivityLog('No command history recorded.');
    return true;
  }
  historyEntries.forEach((entry) => {
    const paddedId = String(entry.id).padStart(5, ' ');
    addActivityLog(`${paddedId}  ${entry.timestamp}  ${entry.command}`);
  });
  return true;
};

/**
 * Handles the 'help' command by printing educational Kubernetes CLI reference commands,
 * or Admin test CLI commands if secret dev mode is unlocked.
 *
 * @param cmdLower - Normalized lowercase command string.
 * @param addActivityLogOrCtx - Log callback function or execution command context.
 * @returns True if command was matched and handled; false otherwise.
 */
export const handleHelpCommand = (cmdLower: string, addActivityLogOrCtx: ((line: string) => void) | CommandContext): boolean => {
  if (cmdLower !== 'help') return false;

  let addActivityLog: (line: string) => void;
  let isAdmin = false;

  if (typeof addActivityLogOrCtx === 'function') {
    addActivityLog = addActivityLogOrCtx;
  } else {
    addActivityLog = addActivityLogOrCtx.addActivityLog;
    const store = addActivityLogOrCtx.getStoreState();
    isAdmin = store.isAdminAuthenticated;
  }

  if (isAdmin) {
    const nextMinor = getNextMinorVersion(APP_VERSION);
    addActivityLog('Admin CLI Commands:');
    addActivityLog(`  try version update <version>          Simulate update notification button (e.g. try version update ${nextMinor})`);
    addActivityLog(`  try version current <version>         Simulate current application version (e.g. try version current ${APP_VERSION})`);
    addActivityLog('  try version clear                     Clear simulated current version');
    addActivityLog('  try clear                             Clear all simulated version settings');
    addActivityLog('  try status                            View secret mode status');
    addActivityLog('  logout / exit                         Exit Admin Mode and return to standard CLI');
    return true;
  }

  addActivityLog('Available educational Kubernetes commands:');
  addActivityLog('  kubectl config get-contexts           List available user context identities');
  addActivityLog('  kubectl config current-context        Show current active user identity');
  addActivityLog('  kubectl config use-context <user>     Switch active user context identity');
  addActivityLog('  kubectl config view                   View current kubeconfig digital credentials');
  addActivityLog('  kubectl get pods                      List all pods on the canvas');
  addActivityLog('  kubectl get deployments               List deployments on the canvas');
  addActivityLog('  kubectl get services                  List services on the canvas');
  addActivityLog('  kubectl get namespaces                List namespaces on the canvas');
  addActivityLog('  kubectl get statefulsets              List statefulsets on the canvas');
  addActivityLog('  kubectl get pvcs                      List persistentvolumeclaims on the canvas');
  addActivityLog('  kubectl get all                       List all resources on the canvas');
  addActivityLog('  kubectl scale deployment/<name>       Scale replicas of a deployment');
  addActivityLog('  kubectl set image deployment/<name>   Set container image (triggers Rolling Update)');
  addActivityLog('  kubectl set resources deployment/<name> --limits=cpu=500m,memory=256Mi  Set resource limits');
  addActivityLog('  kubectl rollout status deploy/<name>  Check progress of a rolling update');
  addActivityLog('  kubectl rollout history deploy/<name> View rollout revision history');
  addActivityLog('  kubectl rollout undo deploy/<name>    Rollback to the previous deployment revision');
  addActivityLog('  kubectl delete pod <name>             Delete pod (triggers replica controller self-healing)');
  addActivityLog('  kubectl delete deployment <name>       Delete deployment (or statefulset)');
  addActivityLog('  kubectl delete service <name>          Delete service');
  addActivityLog('  kubectl get roles                     List all roles on the canvas');
  addActivityLog('  kubectl get rolebindings              List role bindings on the canvas');
  addActivityLog('  kubectl describe role <name>          Describe role specifications & rules');
  addActivityLog('  kubectl get configmaps                List all configmaps on the canvas');
  addActivityLog('  kubectl describe cm <name>            Describe configmap specifications & data');
  addActivityLog('  kubectl get secrets                   List all secrets on the canvas');
  addActivityLog('  kubectl describe secret <name>        Describe secret specifications & data');
  addActivityLog('  kubectl logs <pod-name>               Stream live container stdout logs');
  addActivityLog('  kubectl describe deploy <name>        Describe deployment specifications');
  addActivityLog('  kubectl describe pod <name>           Describe pod specifications & events');
  addActivityLog('  kubectl describe service <name>       Describe service type & port');
  addActivityLog('  kubectl describe namespace <name>     Describe namespace status');
  addActivityLog('  kubectl describe ingress <name>       Describe ingress host & backend');
  addActivityLog('  kubectl describe pvc <name>           Describe PVC storage details');
  addActivityLog('  kubectl describe hpa <name>           Describe HPA min/max/CPU target');
  addActivityLog('  kubectl exec <pod-name> -- env        Print container environment variables');
  addActivityLog('  history                               View command execution history with timestamps');
  addActivityLog('  clear                                 Clear the console log list');

  return true;
};
