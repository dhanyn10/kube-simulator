import { AlertTriangle, Check } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface ValidationSummaryProps {
  readonly testId: string;
  readonly resourceLabel: string;
  readonly issueKeyPrefix: string;
  readonly issues: readonly string[];
}

/** Shared pre-deploy checklist used by resource settings dialogs. */
export const ValidationSummary = ({ testId, resourceLabel, issueKeyPrefix, issues }: ValidationSummaryProps) => {
  const hasIssues = issues.length > 0;

  return (
    <div
      data-testid={testId}
      className={classNames(
        'rounded-lg border px-3 py-2 text-[10px]',
        hasIssues
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
      )}
    >
      <div className="flex items-center gap-1.5 font-semibold">
        {hasIssues ? <AlertTriangle size={12} /> : <Check size={12} />}
        <span>
          {hasIssues
            ? `${issues.length} item(s) to review before deploying`
            : `${resourceLabel} configuration looks valid`}
        </span>
      </div>
      {hasIssues && (
        <ul className="mt-1 space-y-0.5 list-disc list-inside">
          {issues.map((issue, index) => (
            <li key={`${issueKeyPrefix}-${issue.slice(0, 16)}-${index}`}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
