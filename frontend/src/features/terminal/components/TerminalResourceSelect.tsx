import type { Node } from '@xyflow/react';
import { classNames } from '@/lib/utils';

interface ResourceSelectProps {
  loggableResources: Node[];
  terminalSelectedResourceId: string | null;
  setTerminalSelectedResourceId: (id: string | null) => void;
  isDark: boolean;
}

export const TerminalResourceSelect = ({
  loggableResources,
  terminalSelectedResourceId,
  setTerminalSelectedResourceId,
  isDark,
}: ResourceSelectProps) => (
  <div className="flex items-center gap-1.5 animate-in fade-in duration-200">
    <span className={classNames("text-[10px] font-mono uppercase font-bold", isDark ? "text-slate-500" : "text-slate-400")}>RESOURCE:</span>
    <select
      data-testid="terminal-resource-select"
      value={terminalSelectedResourceId || ''}
      onChange={(e) => setTerminalSelectedResourceId(e.target.value)}
      className={classNames(
        "border rounded px-2 py-0.5 text-[10px] font-mono focus:outline-none focus:border-blue-500/50",
        isDark
          ? "bg-slate-900 text-slate-200 border-slate-800"
          : "bg-white text-slate-800 border-slate-200"
      )}
    >
      {loggableResources.map(r => (
        <option key={r.id} value={r.id}>
          {r.type.toLowerCase()}/{(r.data?.label as string) || r.id}
        </option>
      ))}
    </select>
  </div>
);
