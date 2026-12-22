import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { IAMStep } from './useKubeIamWizard';

export interface IAMWizardFooterProps {
  readonly currentStep: IAMStep;
  readonly colorMode: string;
  readonly isEditMode?: boolean;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onFinish: () => void;
}

/**
 * Footer actions for the IAM wizard (Previous/Next/Finish) with step indication.
 */
export const IAMWizardFooter: React.FC<IAMWizardFooterProps> = ({
  currentStep,
  colorMode,
  isEditMode = false,
  onPrevious,
  onNext,
  onFinish,
}) => {
  const isDark = colorMode === 'dark';

  return (
    <div className={classNames("flex items-center justify-between pt-4 border-t mt-4", isDark ? "border-slate-700/50" : "border-slate-200")}>
      {currentStep > 1 ? (
        <button
          type="button"
          onClick={onPrevious}
          className={classNames(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer',
            isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          )}
        >
          <ArrowLeft size={14} />
          Previous
        </button>
      ) : <div />}

      {currentStep < 3 ? (
        <button
          type="button"
          onClick={onNext}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-sm cursor-pointer"
        >
          Next
          <ArrowRight size={14} />
        </button>
      ) : (
        <button
          type="button"
          onClick={onFinish}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-sm cursor-pointer"
        >
          <CheckCircle2 size={14} />
          {isEditMode ? 'Update User' : 'Create User'}
        </button>
      )}
    </div>
  );
};
