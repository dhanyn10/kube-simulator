import React from 'react';
import { CheckCircle2, Copy } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { YamlSearchResult } from './yamlSearchHelpers';

interface YamlManifestViewerProps {
  formattedContent: string;
  searchQuery: string;
  searchResult: YamlSearchResult;
  activeMatchIndex: number;
  isDark: boolean;
  copied: boolean;
  onCopy: () => void;
  viewerRef: React.RefObject<HTMLDivElement | null>;
}

const getMatchHighlightClass = (isActive: boolean, isDark: boolean): string => {
  if (isActive) {
    return isDark
      ? 'bg-amber-400 text-slate-950 font-bold ring-1 ring-amber-300 shadow-sm'
      : 'bg-amber-500 text-white font-bold ring-1 ring-amber-600 shadow-sm';
  }
  return isDark
    ? 'bg-amber-400/25 text-amber-300'
    : 'bg-amber-200 text-amber-900';
};

/** YAML manifest code viewer with sticky copy button and search highlighting. */
export function YamlManifestViewer({
  formattedContent,
  searchQuery,
  searchResult,
  activeMatchIndex,
  isDark,
  copied,
  onCopy,
  viewerRef,
}: Readonly<YamlManifestViewerProps>) {
  return (
    <div className="relative flex-1 flex flex-col min-w-0 overflow-hidden">
      {/* Sticky Copy Button at Top-Right of YAML Block */}
      <div className="absolute top-3 right-3 z-10">
        <button
          type="button"
          data-testid="yaml-modal-copy-btn"
          onClick={onCopy}
          className={classNames(
            'px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-md border backdrop-blur-md transition-all active:scale-95 cursor-pointer',
            isDark
              ? 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-slate-600'
              : 'bg-white/95 hover:bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300'
          )}
        >
          {copied ? (
            <>
              <CheckCircle2 size={13} className="text-emerald-500" />
              <span className="text-emerald-500 font-medium">Copied!</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              <span>Copy YAML</span>
            </>
          )}
        </button>
      </div>

      <div
        ref={viewerRef}
        data-testid="yaml-code-viewer"
        className={classNames(
          'flex-1 p-6 font-mono text-[11px] leading-relaxed overflow-auto select-all custom-scrollbar',
          isDark ? 'bg-slate-950 text-emerald-500/90' : 'bg-slate-50 text-emerald-700/90'
        )}
      >
        {!formattedContent && (
          <pre data-testid="yaml-viewer-pre"># No resources generated yet.</pre>
        )}

        {formattedContent && !searchQuery.trim() && (
          <pre data-testid="yaml-viewer-pre">{formattedContent}</pre>
        )}

        {formattedContent && searchQuery.trim() && (
          <div className="font-mono text-[11px] leading-relaxed whitespace-pre select-text">
            {searchResult.lines.map((line) => (
              <div key={`line-${line.lineIndex}`} className="min-h-[1.25rem]">
                {line.segments.map((seg, sIdx) => {
                  if (!seg.isMatch) {
                    return <span key={`seg-${line.lineIndex}-${sIdx}`}>{seg.text}</span>;
                  }
                  const isActive = seg.matchIndex === activeMatchIndex;
                  return (
                    <mark
                      key={`match-${seg.matchIndex}`}
                      data-match-index={seg.matchIndex}
                      data-active-match={isActive ? 'true' : undefined}
                      className={classNames(
                        'rounded px-0.5 transition-all font-mono',
                        getMatchHighlightClass(isActive, isDark)
                      )}
                    >
                      {seg.text}
                    </mark>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
