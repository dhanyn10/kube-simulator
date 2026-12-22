import { ShieldCheck } from 'lucide-react';
import type { KubeIAMUser } from '@/types';
import { classNames } from '@/lib/utils';

interface TerminalAuthSelectorProps {
  isDark: boolean;
  activeIdentity: string;
  iamUsers: KubeIAMUser[];
  setActiveIdentity: (identity: string) => void;
  setKubeIamModalOpen: (open: boolean) => void;
}

export const TerminalAuthSelector = ({
  isDark,
  activeIdentity,
  iamUsers,
  setActiveIdentity,
  setKubeIamModalOpen,
}: TerminalAuthSelectorProps) => (
  <div data-testid="terminal-auth-section" className="flex items-center gap-1.5">
    <button
      type="button"
      onClick={() => setKubeIamModalOpen(true)}
      title="Open Kube IAM Management"
      className={classNames(
        "p-1 rounded transition-colors flex items-center gap-1 text-[10px] font-mono font-semibold",
        isDark ? "hover:bg-slate-800 text-emerald-400" : "hover:bg-slate-200 text-emerald-600"
      )}
    >
      <ShieldCheck size={13} />
      <span>Auth:</span>
    </button>
    <select
      data-testid="terminal-identity-select"
      value={activeIdentity}
      onChange={(e) => setActiveIdentity(e.target.value)}
      className={classNames(
        "border rounded px-2 py-0.5 text-[10px] font-mono focus:outline-none focus:border-emerald-500/50",
        isDark
          ? "bg-slate-900 text-emerald-400 border-slate-800"
          : "bg-white text-emerald-700 border-slate-200"
      )}
      title="Active K8s User Identity Context"
    >
      <option value="system:admin">system:admin</option>
      {iamUsers.map((u) => (
        <option key={u.id} value={u.username}>
          {u.username}
        </option>
      ))}
    </select>
  </div>
);
