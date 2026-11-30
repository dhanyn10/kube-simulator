import { useMemo } from 'react';
import { Node } from '@xyflow/react';
import { Box, CheckCircle2, Layers, Play, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatLogLineContent } from '@/activities/terminal';
import type { CommandDecoration } from '@/activities/terminal/useCommandDecorations';

export interface TerminalLogBodyProps {
  isSimulating: boolean;
  terminalActiveTab: 'activity' | 'logs';
  activeLogs: string[];
  loggableResources: Node[];
  paginatedLogs: string[];
  searchQuery: string;
  colorMode: 'dark' | 'light';
  startSimulation: () => void;
  currentPage: number;
  pageSize: number;
  commandDecorations?: CommandDecoration[];
  registerLineRef?: (lineIndex: number, element: HTMLDivElement | null) => void;
}

export const TerminalLogBody = ({
  isSimulating,
  terminalActiveTab,
  activeLogs,
  loggableResources,
  paginatedLogs,
  searchQuery,
  colorMode,
  startSimulation,
  currentPage,
  pageSize,
  commandDecorations = [],
  registerLineRef,
}: TerminalLogBodyProps) => {
  const decorationByLine = useMemo(
    () => new Map<number, CommandDecoration>(
      commandDecorations.map((decoration) => [decoration.lineIndex, decoration] as const)
    ),
    [commandDecorations]
  );

  if (!isSimulating && terminalActiveTab === 'activity' && activeLogs.length === 0) {
    return (
      <div className={cn(
        "terminal-empty-state",
        colorMode === 'dark' ? "text-slate-600" : "text-slate-400"
      )}>
        <Box size={24} className="opacity-25" />
        <div className="space-y-0.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Terminal Idle</p>
          <p className="text-[10px] max-w-xs">Click the "Play" button in the top menu to apply manifests and start cluster operations, or type commands below.</p>
        </div>
        <button
          type="button"
          onClick={() => startSimulation()}
          className="mt-2 flex items-center gap-1.5 px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold uppercase tracking-wider shadow"
        >
          <Play size={10} fill="currentColor" /> Apply Manifests
        </button>
      </div>
    );
  }

  if (terminalActiveTab === 'logs' && loggableResources.length === 0) {
    return (
      <div className={cn(
        "terminal-empty-state",
        colorMode === 'dark' ? "text-slate-600" : "text-slate-400"
      )}>
        <Layers size={24} className="opacity-25" />
        <div className="space-y-0.5">
          <p className="text-eyebrow">No Loggable Resources</p>
          <p className="text-[10px] max-w-xs">Add a Pod, Deployment, or ReplicaSet to the canvas to view container logs.</p>
        </div>
      </div>
    );
  }

  if (paginatedLogs.length === 0) {
    return (
      <div className={cn(
        "h-full flex items-center justify-center",
        colorMode === 'dark' ? "text-slate-600" : "text-slate-400"
      )}>
        <span className="text-[10px] uppercase font-bold tracking-wider">
          {searchQuery ? "No matches found" : "Waiting for log stream..."}
        </span>
      </div>
    );
  }

  return (
    <>
      {paginatedLogs.map((line, index) => {
        const actualIndex = terminalActiveTab === 'logs'
          ? (currentPage - 1) * pageSize + index
          : index;
        const key = `log-${terminalActiveTab}-${actualIndex}-${line}`;
        const decoration = decorationByLine.get(actualIndex);
        return (
          <div
            key={key}
            ref={decoration ? (element) => registerLineRef?.(actualIndex, element) : undefined}
            className="flex items-start gap-2 whitespace-pre-wrap select-text leading-relaxed"
          >
            {decoration && (
              <span
                data-testid={`command-status-${actualIndex}`}
                title={decoration.status === 'failure' ? 'Command failed' : 'Command succeeded'}
                aria-label={decoration.status === 'failure' ? 'Command failed' : 'Command succeeded'}
                className={cn(
                  'mt-0.5 shrink-0',
                  decoration.status === 'failure' ? 'text-rose-500' : 'text-emerald-500'
                )}
              >
                {decoration.status === 'failure' ? <XCircle size={10} /> : <CheckCircle2 size={10} />}
              </span>
            )}
            {formatLogLineContent(line, colorMode, searchQuery)}
          </div>
        );
      })}
    </>
  );
};
