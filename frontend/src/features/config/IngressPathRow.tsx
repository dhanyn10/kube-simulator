import { Server, Trash2 } from 'lucide-react';
import { IngressPathRule } from '@/types';
import type { IngressPathRowErrors } from './ingressPaths';
import { classNames, normalizeIngressPath } from '@/lib/utils';

export interface PathRowProps {
  readonly row: IngressPathRule;
  readonly index: number;
  readonly colorMode: 'dark' | 'light';
  readonly serviceNames: string[];
  readonly errors: IngressPathRowErrors;
  readonly canDelete: boolean;
  readonly isDuplicate: boolean;
  readonly onUpdate: (id: string, updates: Partial<IngressPathRule>) => void;
  readonly onDelete: (id: string) => void;
}

type InputTone = 'default' | 'warning' | 'error';

const resolvePathTone = (hasError: boolean, isDuplicate: boolean): InputTone => {
  if (hasError) return 'error';
  if (isDuplicate) return 'warning';
  return 'default';
};

const getInputClass = (colorMode: 'dark' | 'light', tone: InputTone = 'default'): string => {
  if (tone === 'error') {
    return colorMode === 'dark'
      ? 'bg-slate-950 border-red-500/80 text-red-200 focus:border-red-400'
      : 'bg-red-50/40 border-red-500 text-slate-900 focus:border-red-600';
  }
  if (tone === 'warning') {
    return colorMode === 'dark'
      ? 'bg-slate-950 border-amber-500/80 text-amber-200 focus:border-amber-400'
      : 'bg-amber-50/40 border-amber-500 text-slate-900 focus:border-amber-600';
  }
  return colorMode === 'dark'
    ? 'bg-slate-950 border-slate-700 text-slate-100 focus:border-rose-500'
    : 'bg-white border-slate-300 text-slate-900 focus:border-rose-500';
};

const FieldError = ({ id, message }: { readonly id: string; readonly message?: string }) => {
  if (!message) return null;
  return (
    <p id={id} data-testid={id} className="text-[9px] text-red-400 leading-tight">
      {message}
    </p>
  );
};

export const PathRow = ({
  row,
  index,
  colorMode,
  serviceNames,
  errors,
  canDelete,
  isDuplicate,
  onUpdate,
  onDelete,
}: PathRowProps) => {
  const pathType = row.pathType || 'Prefix';
  const nextPathType = pathType === 'Prefix' ? 'Exact' : 'Prefix';
  const pathTone = resolvePathTone(Boolean(errors.path), isDuplicate);
  const serviceTone: InputTone = errors.service ? 'error' : 'default';
  const portTone: InputTone = errors.port ? 'error' : 'default';

  return (
    <div
      className={classNames(
        'p-3 rounded-lg border flex flex-col sm:flex-row items-stretch sm:items-center gap-3',
        colorMode === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
      )}
    >
      <div className="flex-1 space-y-1">
        <div className="flex items-center justify-between">
          <label
            htmlFor={`path-input-${row.id}`}
            className="text-[10px] font-semibold uppercase tracking-wider text-slate-500"
          >
            Path #{index + 1}
          </label>
          <button
            type="button"
            onClick={() => onUpdate(row.id, { pathType: nextPathType })}
            aria-label={`Path type ${pathType} for path ${index + 1}`}
            title="Toggle between Prefix and Exact matching"
            className={classNames(
              'px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold border transition-colors cursor-pointer',
              pathType === 'Exact'
                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            )}
          >
            {pathType}
          </button>
        </div>
        <input
          id={`path-input-${row.id}`}
          type="text"
          value={row.path}
          onChange={(event) => onUpdate(row.id, { path: event.target.value })}
          onBlur={() => onUpdate(row.id, { path: normalizeIngressPath(row.path) })}
          placeholder="/api"
          aria-invalid={Boolean(errors.path)}
          className={classNames(
            'w-full px-3 py-1.5 rounded-md border text-xs font-mono transition-colors',
            getInputClass(colorMode, pathTone)
          )}
        />
        <FieldError id={`path-error-${row.id}`} message={errors.path} />
      </div>

      <div className="flex-1 space-y-1">
        <label
          htmlFor={`service-select-${row.id}`}
          className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1"
        >
          <Server size={10} /> Target Service
        </label>
        <select
          id={`service-select-${row.id}`}
          value={row.serviceName || ''}
          onChange={(event) => onUpdate(row.id, { serviceName: event.target.value })}
          aria-invalid={Boolean(errors.service)}
          className={classNames(
            'w-full px-3 py-1.5 rounded-md border text-xs font-mono transition-colors cursor-pointer',
            getInputClass(colorMode, serviceTone)
          )}
        >
          {serviceNames.length === 0 ? (
            <option value="">No ClusterIP Services</option>
          ) : (
            serviceNames.map((name) => (
              <option key={`service-opt-${row.id}-${name}`} value={name}>
                {name}
              </option>
            ))
          )}
        </select>
        <FieldError id={`service-error-${row.id}`} message={errors.service} />
      </div>

      <div className="w-24 space-y-1">
        <label
          htmlFor={`port-input-${row.id}`}
          className="text-[10px] font-semibold uppercase tracking-wider text-slate-500"
        >
          Port
        </label>
        <input
          id={`port-input-${row.id}`}
          type="number"
          min={1}
          max={65535}
          value={row.servicePort ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onUpdate(row.id, { servicePort: value === '' ? undefined : Number(value) });
          }}
          aria-invalid={Boolean(errors.port)}
          className={classNames(
            'w-full px-3 py-1.5 rounded-md border text-xs font-mono transition-colors',
            getInputClass(colorMode, portTone)
          )}
        />
        <FieldError id={`port-error-${row.id}`} message={errors.port} />
      </div>

      <div className="flex items-center sm:self-end sm:mb-1">
        <button
          type="button"
          disabled={!canDelete}
          onClick={() => onDelete(row.id)}
          aria-label={`Delete path ${row.path}`}
          className={classNames(
            'p-2 rounded-md transition-colors',
            canDelete
              ? 'text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer'
              : 'text-slate-600 opacity-40 cursor-not-allowed'
          )}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
};
