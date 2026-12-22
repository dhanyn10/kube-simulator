import { AlertTriangle, CheckCircle2, Copy, Globe, Info, Terminal } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { YamlRunbookStep } from './yamlRunbookModel';

interface YamlRunbookProps {
  readonly steps: YamlRunbookStep[];
  readonly colorMode: 'dark' | 'light';
  readonly copiedCommandId: string | null;
  readonly onCopyCommand: (id: string, command: string) => void;
  readonly title?: string;
  readonly description?: string;
}

const getStepContainerClass = (
  tone: YamlRunbookStep['tone'],
  alternative: boolean,
  isDark: boolean
): string => {
  if (tone === 'warning') {
    return isDark ? 'bg-amber-500/10 border-amber-500/40' : 'bg-amber-50 border-amber-300';
  }
  if (alternative) {
    return isDark ? 'bg-violet-500/5 border-violet-500/30' : 'bg-violet-50 border-violet-200';
  }
  return isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200';
};

const getStepBadgeClass = (tone: YamlRunbookStep['tone'], alternative: boolean): string => {
  if (tone === 'warning') return 'bg-amber-500 text-white';
  if (alternative) return 'bg-violet-600 text-white';
  return 'bg-blue-600 text-white';
};

/**
 * Renders the ordered kubectl instructions shown before the generated YAML.
 */
export function YamlRunbook({
  steps,
  colorMode,
  copiedCommandId,
  onCopyCommand,
  title,
  description,
}: Readonly<YamlRunbookProps>) {
  const isDark = colorMode === 'dark';
  const headingTitle = title || 'Deployment Runbook';
  const headingDesc =
    description ||
    'Follow these steps in order from your terminal. If you use Docker Desktop, simply make sure "Enable Kubernetes" is checked in Settings.';

  return (
    <div className={classNames('flex-1 overflow-auto custom-scrollbar p-6', isDark ? 'bg-slate-950' : 'bg-slate-50')}>
      <div className="max-w-3xl mx-auto flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h3 className={classNames('text-xs font-bold uppercase tracking-wider flex items-center gap-2', isDark ? 'text-slate-200' : 'text-slate-800')}>
            <Terminal size={14} className="text-blue-500" />
            {headingTitle}
          </h3>
          <p className={classNames('text-[11px] leading-relaxed', isDark ? 'text-slate-400' : 'text-slate-600')}>
            {headingDesc}
          </p>
        </div>

        <ol className="flex flex-col gap-3">
          {steps.map((step, stepIndex) => (
            <li
              key={step.id}
              data-testid={`yaml-runbook-step-${step.id}`}
              className={classNames(
                'rounded-xl border p-4 flex flex-col gap-3',
                getStepContainerClass(step.tone, Boolean(step.alternative), isDark)
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={classNames(
                    'w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold',
                    getStepBadgeClass(step.tone, Boolean(step.alternative))
                  )}
                >
                  {step.tone === 'warning' ? <AlertTriangle size={12} /> : stepIndex + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={classNames('text-[9px] font-bold uppercase tracking-wider', isDark ? 'text-slate-500' : 'text-slate-400')}>
                      Step {stepIndex + 1}
                    </span>
                    <span className={classNames('text-xs font-bold', isDark ? 'text-slate-200' : 'text-slate-800')}>
                      {step.title}
                    </span>
                    {step.alternative && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-400 border border-violet-500/30">
                        Alternative
                      </span>
                    )}
                    {(step.id === 'docker-desktop-context' || step.requiresSetup) && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-500 border border-blue-500/30">
                        Before Apply
                      </span>
                    )}
                  </div>
                  <p className={classNames('text-[11px] leading-relaxed', isDark ? 'text-slate-400' : 'text-slate-600')}>
                    {step.description}
                  </p>
                </div>
              </div>

              {step.requirements && step.requirements.length > 0 && (
                <div
                  className={classNames(
                    'ml-9 flex flex-col gap-1.5 rounded-lg border p-2.5',
                    isDark ? 'bg-amber-500/10 border-amber-500/40 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-900'
                  )}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle size={11} /> Before you start
                  </span>
                  <ul className="list-disc pl-4 flex flex-col gap-1">
                    {step.requirements.map((requirement) => (
                      <li key={requirement} className="text-[11px] leading-relaxed">
                        {requirement}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {step.commands.length > 0 && (
                <div className="flex flex-col gap-2 pl-9">
                  <span className={classNames('text-[10px] font-bold uppercase tracking-wider', isDark ? 'text-slate-500' : 'text-slate-400')}>
                    Commands
                  </span>
                  {step.commands.map((item, commandIndex) => {
                    const commandId = `${step.id}-${commandIndex}`;
                    const isCopied = copiedCommandId === commandId;
                    return (
                      <div
                        key={commandId}
                        className={classNames(
                          'flex items-start gap-2 rounded-lg border p-2',
                          isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                        )}
                      >
                        <pre
                          className={classNames(
                            'flex-1 min-w-0 whitespace-pre-wrap break-all font-mono text-[10px] leading-relaxed',
                            isDark ? 'text-emerald-400' : 'text-emerald-700'
                          )}
                        >
                          {item.command}
                        </pre>
                        <button
                          type="button"
                          data-testid={`yaml-runbook-copy-${commandId}`}
                          onClick={() => onCopyCommand(commandId, item.command)}
                          className={classNames(
                            'shrink-0 px-2 py-1 rounded text-[9px] font-bold uppercase flex items-center gap-1 transition-colors',
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                              : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                          )}
                        >
                          {isCopied ? (
                            <CheckCircle2 size={10} className="text-emerald-400" />
                          ) : (
                            <Copy size={10} />
                          )}
                          <span>{isCopied ? 'Copied!' : 'Copy'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {step.notes && step.notes.length > 0 && (
                <div
                  className={classNames(
                    'ml-9 flex flex-col gap-1.5 rounded-lg border p-2.5',
                    isDark ? 'bg-slate-800/40 border-slate-700/60 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'
                  )}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 opacity-80">
                    <Info size={11} /> Note
                  </span>
                  <ul className="list-disc pl-4 flex flex-col gap-1">
                    {step.notes.map((note) => (
                      <li key={note} className="text-[11px] leading-relaxed">
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {step.urls && step.urls.length > 0 && (
                <div className={classNames('flex flex-wrap gap-2 pl-9', isDark ? 'text-emerald-400' : 'text-emerald-700')}>
                  {step.urls.map((url) => (
                    <span
                      key={url}
                      className={classNames(
                        'px-2 py-1 rounded font-mono text-[10px] flex items-center gap-1',
                        isDark ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-emerald-50 border border-emerald-200'
                      )}
                    >
                      <Globe size={10} />
                      {url}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
