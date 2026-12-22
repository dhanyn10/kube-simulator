import { ArrowLeft, ArrowRight } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { YamlStage } from './yamlRunbookModel';

interface YamlModalFooterProps {
  stage: YamlStage;
  hasRunbook: boolean;
  isDark: boolean;
  onClose: () => void;
  onSelectStage: (stage: YamlStage) => void;
}

export function YamlModalFooter({
  stage,
  hasRunbook,
  isDark,
  onClose,
  onSelectStage,
}: Readonly<YamlModalFooterProps>) {
  const isCleanup = hasRunbook && stage === 'cleanup';

  return (
    <div
      data-testid="yaml-modal-footer"
      className="flex items-center justify-between w-full"
    >
      {isCleanup ? (
        <button
          type="button"
          data-testid="yaml-btn-back"
          onClick={() => onSelectStage('deploy')}
          className={classNames(
            "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border flex items-center gap-1.5 cursor-pointer",
            isDark
              ? "border-slate-700 hover:bg-slate-800 text-slate-300"
              : "border-slate-300 hover:bg-slate-100 text-slate-700"
          )}
        >
          <ArrowLeft size={13} />
          <span>Deploy & Test</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onClose}
          className={classNames(
            "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border cursor-pointer",
            isDark
              ? "border-slate-700 hover:bg-slate-800 text-slate-300"
              : "border-slate-300 hover:bg-slate-100 text-slate-700"
          )}
        >
          Close
        </button>
      )}

      {isCleanup ? (
        <button
          type="button"
          data-testid="yaml-modal-close-btn"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all active:scale-95 cursor-pointer"
        >
          Close
        </button>
      ) : (
        <div className="flex items-center gap-2">
          {hasRunbook && stage === 'manifest' && (
            <button
              type="button"
              data-testid="yaml-btn-back"
              onClick={() => onSelectStage('prerequisites')}
              className={classNames(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border flex items-center gap-1.5 cursor-pointer",
                isDark
                  ? "border-slate-700 hover:bg-slate-800 text-slate-300"
                  : "border-slate-300 hover:bg-slate-100 text-slate-700"
              )}
            >
              <ArrowLeft size={13} />
              <span>Prerequisites</span>
            </button>
          )}

          {hasRunbook && (stage === 'deploy' || stage === 'localhost') && (
            <button
              type="button"
              data-testid="yaml-btn-back"
              onClick={() => onSelectStage('manifest')}
              className={classNames(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border flex items-center gap-1.5 cursor-pointer",
                isDark
                  ? "border-slate-700 hover:bg-slate-800 text-slate-300"
                  : "border-slate-300 hover:bg-slate-100 text-slate-700"
              )}
            >
              <ArrowLeft size={13} />
              <span>Manifest</span>
            </button>
          )}

          {hasRunbook && stage === 'prerequisites' && (
            <button
              type="button"
              data-testid="yaml-runbook-view-manifest"
              onClick={() => onSelectStage('manifest')}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <span>Next: View Manifest</span>
              <ArrowRight size={13} />
            </button>
          )}

          {hasRunbook && stage === 'manifest' && (
            <button
              type="button"
              data-testid="yaml-btn-next-localhost"
              onClick={() => onSelectStage('deploy')}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <span>Next: Deploy & Test</span>
              <ArrowRight size={13} />
            </button>
          )}

          {hasRunbook && (stage === 'deploy' || stage === 'localhost') && (
            <button
              type="button"
              data-testid="yaml-btn-next-cleanup"
              onClick={() => onSelectStage('cleanup')}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <span>Next: Cleanup</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
