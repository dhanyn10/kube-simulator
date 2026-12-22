import { ArrowRight } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { YamlStage } from './yamlRunbookModel';

interface YamlModalStepperProps {
  stage: YamlStage;
  onSelectStage: (stage: YamlStage) => void;
  isDark: boolean;
}

const ACTIVE_STEP_TAB_CLASS = 'bg-blue-600 text-white shadow-sm';

const getStepTabClass = (stage: YamlStage, target: YamlStage, isDark: boolean): string => {
  if (stage === target) return ACTIVE_STEP_TAB_CLASS;
  return isDark
    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60';
};

export function YamlModalStepper({ stage, onSelectStage, isDark }: Readonly<YamlModalStepperProps>) {
  const isDeployActive = stage === 'deploy' || stage === 'localhost';
  return (
    <div
      className={classNames(
        'px-4 py-2.5 border-b flex items-center gap-2 text-xs font-medium overflow-x-auto shrink-0',
        isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50/80'
      )}
    >
      <button
        type="button"
        data-testid="yaml-tab-runbook"
        onClick={() => onSelectStage('prerequisites')}
        className={classNames(
          'px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shrink-0 text-xs font-semibold cursor-pointer',
          getStepTabClass(stage, 'prerequisites', isDark)
        )}
      >
        <span>1. Prerequisites</span>
      </button>
      <ArrowRight size={12} className="text-slate-500 shrink-0" />
      <button
        type="button"
        data-testid="yaml-tab-manifest"
        onClick={() => onSelectStage('manifest')}
        className={classNames(
          'px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shrink-0 text-xs font-semibold cursor-pointer',
          getStepTabClass(stage, 'manifest', isDark)
        )}
      >
        <span>2. Manifest</span>
      </button>
      <ArrowRight size={12} className="text-slate-500 shrink-0" />
      <button
        type="button"
        data-testid="yaml-tab-deploy"
        onClick={() => onSelectStage('deploy')}
        className={classNames(
          'px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shrink-0 text-xs font-semibold cursor-pointer',
          isDeployActive
            ? ACTIVE_STEP_TAB_CLASS
            : getStepTabClass(stage, 'deploy', isDark)
        )}
      >
        <span>3. Deploy & Test</span>
      </button>
      <ArrowRight size={12} className="text-slate-500 shrink-0" />
      <button
        type="button"
        data-testid="yaml-tab-cleanup"
        onClick={() => onSelectStage('cleanup')}
        className={classNames(
          'px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shrink-0 text-xs font-semibold cursor-pointer',
          getStepTabClass(stage, 'cleanup', isDark)
        )}
      >
        <span>4. Cleanup</span>
      </button>
    </div>
  );
}
