import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Terminal,
} from 'lucide-react';
import { classNames } from '@/lib/utils';
import { YamlSearchBar } from './YamlSearchBar';

interface YamlManifestSidebarProps {
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  totalMatches: number;
  activeMatchIndex: number;
  onNextMatch: () => void;
  onPrevMatch: () => void;
  onClearSearch: () => void;
  colorMode: 'dark' | 'light';
  browserWarnings: string[];
  copiedCommandId: string | null;
  onCopyCommand: (id: string, command: string) => void;
  onDownloadYaml: () => void;
  onGoToLocalhost: () => void;
}

export function YamlManifestSidebar({
  searchQuery,
  onSearchQueryChange,
  totalMatches,
  activeMatchIndex,
  onNextMatch,
  onPrevMatch,
  onClearSearch,
  colorMode,
  browserWarnings,
  copiedCommandId,
  onCopyCommand,
  onDownloadYaml,
  onGoToLocalhost,
}: Readonly<YamlManifestSidebarProps>) {
  const isDark = colorMode === 'dark';
  const isApplyCopied = copiedCommandId === 'apply-manifest-0';

  return (
    <div
      className={classNames(
        'w-full md:w-72 border-l flex flex-col overflow-hidden shrink-0',
        isDark ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50/50 border-slate-200'
      )}
    >
      <YamlSearchBar
        query={searchQuery}
        onQueryChange={onSearchQueryChange}
        totalMatches={totalMatches}
        activeIndex={activeMatchIndex}
        onNextMatch={onNextMatch}
        onPrevMatch={onPrevMatch}
        onClear={onClearSearch}
        colorMode={colorMode}
      />

      <div className="flex-1 p-4 flex flex-col gap-4 overflow-auto custom-scrollbar">
        {/* Quick Action: Download infra.yaml */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-testid="yaml-download-btn"
            onClick={onDownloadYaml}
            className="w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/20 transition-all active:scale-95 cursor-pointer"
          >
            <Download size={14} />
            <span>Download infra.yaml</span>
          </button>
        </div>

        {/* Step: Apply Manifest */}
        <div
          className={classNames(
            'p-3.5 rounded-xl border flex flex-col gap-2.5',
            isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
          )}
        >
          <span
            className={classNames(
              'text-xs font-bold uppercase tracking-wider flex items-center gap-1.5',
              isDark ? 'text-slate-300' : 'text-slate-700'
            )}
          >
            <Terminal size={13} className="text-blue-500" />
            Apply Manifest
          </span>
          <p className={classNames('text-[11px] leading-relaxed', isDark ? 'text-slate-400' : 'text-slate-600')}>
            Run in the folder where you saved <code className="font-mono text-emerald-500 font-semibold">infra.yaml</code>:
          </p>
          <div
            className={classNames(
              'flex items-center gap-2 p-2 rounded-lg border',
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            )}
          >
            <code
              className={classNames(
                'flex-1 min-w-0 font-mono text-[10px] break-all leading-relaxed',
                isDark ? 'text-emerald-400' : 'text-emerald-700'
              )}
            >
              kubectl apply -f infra.yaml
            </code>
            <button
              type="button"
              data-testid="yaml-runbook-copy-apply-manifest-0"
              onClick={() => onCopyCommand('apply-manifest-0', 'kubectl apply -f infra.yaml')}
              className={classNames(
                'shrink-0 px-2 py-1 rounded-md text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer',
                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
              )}
            >
              {isApplyCopied ? (
                <CheckCircle2 size={11} className="text-emerald-400" />
              ) : (
                <Copy size={11} />
              )}
              <span>{isApplyCopied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Readiness Warnings */}
        {browserWarnings.length > 0 && (
          <div
            data-testid="yaml-browser-warning-banner"
            className={classNames(
              'p-3.5 rounded-xl border flex flex-col gap-2',
              isDark ? 'bg-amber-500/10 border-amber-500/40' : 'bg-amber-50 border-amber-300'
            )}
          >
            <span
              className={classNames(
                'text-xs font-bold flex items-center gap-1.5',
                isDark ? 'text-amber-300' : 'text-amber-800'
              )}
            >
              <AlertTriangle size={13} />
              Not ready for browser test ({browserWarnings.length})
            </span>
            <p className={classNames('text-[11px] leading-relaxed', isDark ? 'text-amber-200/80' : 'text-amber-900/80')}>
              Some cards are missing or incomplete. Check the diagnostics before testing at localhost.
            </p>
            <button
              type="button"
              onClick={onGoToLocalhost}
              className={classNames(
                'self-start px-2.5 py-1 rounded-md text-[10px] font-bold uppercase transition-colors cursor-pointer',
                isDark
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200'
                  : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
              )}
            >
              See the fixes
            </button>
          </div>
        )}

        <div
          className={classNames(
            'mt-auto p-3 rounded-lg border border-dashed flex flex-col gap-1.5',
            isDark ? 'bg-blue-500/5 border-blue-500/20' : 'bg-blue-50 border-blue-200'
          )}
        >
          <span className="text-[10px] font-bold uppercase text-blue-500 tracking-wider">Pro Tip</span>
          <p className={classNames('text-[11px] leading-normal', isDark ? 'text-slate-400' : 'text-slate-600')}>
            Ensure your context is set to <code className="bg-slate-800 text-emerald-400 px-1 py-0.5 rounded font-mono text-[10px]">docker-desktop</code> before applying.
          </p>
        </div>
      </div>
    </div>
  );
}
