import { Shield, Plus, Trash2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { K8sNodeData, K8sRoleRule } from '@/types';
import { hasNodeNamespace } from '@/domain/k8s/namespaceUtils';
import {
  AVAILABLE_VERBS,
  getVerbButtonStyles,
  useRoleConfigHandler
} from './useRoleConfig';

interface RoleConfigProps {
  data: K8sNodeData;
  nodeId: string;
  performUpdate?: (updates: any) => void;
}

const getScopeButtonClass = (selected: boolean, colorMode: string): string => {
  if (selected) return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50';
  return colorMode === 'dark'
    ? 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-slate-200'
    : 'bg-slate-100 text-slate-600 border-slate-200 hover:text-slate-900';
};

/**
 * Interactive Role configuration panel: lists the node's RBAC rules with verb toggles,
 * rule add/remove, and resource disconnect actions (via `useRoleConfigHandler`).
 *
 * @param props - `{ data: K8sNodeData, nodeId: string }`.
 * @returns Rules editing UI for the Role node.
 */
export const RoleConfig = ({ data, nodeId, performUpdate }: RoleConfigProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const rules: K8sRoleRule[] = data.rules || [];
  const roleNode = nodes.find((node) => node.id === nodeId);
  const inNamespace = hasNodeNamespace(roleNode, nodes);
  const effectiveRoleKind: 'Role' | 'ClusterRole' = data.roleKind || (inNamespace ? 'Role' : 'ClusterRole');
  const applyRoleKind = (roleKind: 'Role' | 'ClusterRole') => {
    if (performUpdate) {
      performUpdate({ roleKind });
      return;
    }
    useFlowStore.getState().updateNodeData(nodeId, { roleKind });
  };

  const {
    handleDisconnectResource,
    handleAddRule,
    handleRemoveRule,
    handleToggleVerb
  } = useRoleConfigHandler(nodeId, rules);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <span className={classNames("block text-[9px] font-semibold", colorMode === 'dark' ? "text-slate-400" : "text-slate-600")}>
          Scope
        </span>
        <div className="flex gap-1.5">
          {(['Role', 'ClusterRole'] as const).map((kind) => {
            const selected = effectiveRoleKind === kind;
            return (
              <button
                key={`role-kind-${kind}`}
                type="button"
                onClick={() => applyRoleKind(kind)}
                className={classNames(
                  "px-2 py-1 rounded text-[10px] font-mono border transition-colors",
                  getScopeButtonClass(selected, colorMode)
                )}
              >
                {kind}
              </button>
            );
          })}
        </div>
        <p className="text-[9px] text-slate-500">
          {effectiveRoleKind === 'Role' ? 'Namespace-scoped permissions' : 'Cluster-wide permissions'}
        </p>
      </div>

      <div className="flex items-center justify-between pb-2 border-b border-slate-700/30">
        <div className="flex items-center gap-2">
          <Shield size={14} className="text-indigo-400" />
          <h3 className={classNames("text-eyebrow", colorMode === 'dark' ? "text-slate-200" : "text-slate-700")}>
            RBAC Role Rules
          </h3>
        </div>
        <button
          type="button"
          onClick={handleAddRule}
          className="flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
        >
          <Plus size={10} /> Add Rule
        </button>
      </div>

      <div className="space-y-3">
        {rules.map((rule, ruleIdx) => {
          const ruleKey = `role-rule-${rule.apiGroups?.join('_') || 'core'}-${rule.resources?.join('_') || 'empty'}-${rule.verbs?.join('_') || 'none'}`;
          return (
            <div
              key={ruleKey}
              className={classNames(
                "p-2.5 rounded-lg border space-y-2 relative group",
                colorMode === 'dark' ? "bg-slate-900/60 border-slate-800" : "bg-slate-50 border-slate-200"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-indigo-400 font-mono">
                  Rule #{ruleIdx + 1}
                </span>
                {rules.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveRule(ruleIdx)}
                    className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-slate-800 transition-colors"
                    title="Remove rule"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className={classNames("block text-[9px] font-semibold", colorMode === 'dark' ? "text-slate-400" : "text-slate-600")}>
                    Target Resources:
                  </span>
                  <span className="text-[8px] text-slate-500 italic">
                    (Click badge to disconnect edge)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {rule.resources && rule.resources.length > 0 ? (
                    rule.resources.map((res) => (
                      <button
                        key={`res-item-${res}`}
                        type="button"
                        onClick={() => handleDisconnectResource(res)}
                        title="Click to disconnect resource"
                        className="text-[9px] font-mono badge-chip bg-indigo-500/20 border-indigo-500/50 text-indigo-300 font-bold hover:bg-red-500/20 hover:border-red-500/50 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        {res} ×
                      </button>
                    ))
                  ) : (
                    <span className="text-[9px] text-amber-400/80 italic">
                      No target resources connected. Connect Role to a workload card on canvas.
                    </span>
                  )}
                </div>
              </div>

              <div>
                <span className={classNames("block text-[9px] font-semibold mb-1", colorMode === 'dark' ? "text-slate-400" : "text-slate-600")}>
                  Allowed Verbs:
                </span>
                <div className="flex flex-wrap gap-1">
                  {AVAILABLE_VERBS.map((verb) => {
                    const isSelected = rule.verbs?.includes(verb);
                    return (
                      <button
                        key={`verb-item-${verb}`}
                        type="button"
                        onClick={() => handleToggleVerb(ruleIdx, verb)}
                        className={classNames(
                          "text-[9px] font-mono badge-chip transition-colors",
                          getVerbButtonStyles(isSelected, colorMode)
                        )}
                      >
                        {verb}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}

        {rules.length === 0 && (
          <div className="text-center py-4 text-slate-500 text-[10px]">
            No RBAC rules defined. Click "Add Rule" to start.
          </div>
        )}
      </div>
    </div>
  );
};
