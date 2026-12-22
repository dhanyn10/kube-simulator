import React from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { IAMStep } from './useKubeIamWizard';
import { getStepBadgeClass, getStepTextClass } from './kubeIamHelpers';

export interface IAMStepperProps {
  readonly currentStep: IAMStep;
  readonly colorMode: string;
  readonly isEditMode?: boolean;
  readonly onReset: () => void;
}

/**
 * Horizontal stepper (left nav) of the IAM creation/edit wizard, with reset action.
 */
export const IAMStepper: React.FC<IAMStepperProps> = ({ currentStep, colorMode, isEditMode = false, onReset }) => {
  const isDark = colorMode === 'dark';

  return (
    <div className={classNames('w-48 pr-4 border-r flex flex-col justify-between py-1', isDark ? 'border-slate-800' : 'border-slate-200')}>
      <div className="space-y-6 relative">
        <div className={classNames('absolute left-3.5 top-3 bottom-3 w-0.5 -z-0', isDark ? 'bg-slate-800' : 'bg-slate-200')} />

        <div className="flex items-start gap-3 relative z-10">
          <div className={classNames('w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors', getStepBadgeClass(1, currentStep, isDark))}>
            {currentStep > 1 ? <Check size={14} /> : '1'}
          </div>
          <div>
            <p className={classNames('text-xs font-semibold', getStepTextClass(1, currentStep, isDark))}>
              User Details
            </p>
            <p className={classNames('text-[10px]', isDark ? 'text-slate-500' : 'text-slate-400')}>
              Specify username
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 relative z-10">
          <div className={classNames('w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors', getStepBadgeClass(2, currentStep, isDark))}>
            {currentStep > 2 ? <Check size={14} /> : '2'}
          </div>
          <div>
            <p className={classNames('text-xs font-semibold', getStepTextClass(2, currentStep, isDark))}>
              Set Permissions
            </p>
            <p className={classNames('text-[10px]', isDark ? 'text-slate-500' : 'text-slate-400')}>
              Access policies
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 relative z-10">
          <div className={classNames('w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors', getStepBadgeClass(3, currentStep, isDark))}>
            3
          </div>
          <div>
            <p className={classNames('text-xs font-semibold', getStepTextClass(3, currentStep, isDark))}>
              {isEditMode ? 'Review & Update' : 'Review & Create'}
            </p>
            <p className={classNames('text-[10px]', isDark ? 'text-slate-500' : 'text-slate-400')}>
              Confirm details
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onReset}
        className={classNames(
          'flex items-center gap-1.5 text-xs transition-colors pt-4 border-t cursor-pointer',
          isDark
            ? 'border-slate-800 text-slate-400 hover:text-slate-200'
            : 'border-slate-200 text-slate-500 hover:text-slate-800'
        )}
      >
        <ArrowLeft size={12} />
        {isEditMode ? 'Cancel Editing' : 'Cancel Wizard'}
      </button>
    </div>
  );
};
