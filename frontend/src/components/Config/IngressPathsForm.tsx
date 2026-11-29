import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Route, Server, Trash2 } from 'lucide-react';
import { useFlowStore } from '@/store';
import { IngressPathRule } from '@/types';
import {
  getDuplicateIngressPaths,
  getIngressPathRowErrors,
  haveIngressPathsChanged,
  resolveIngressClusterIpServices,
  type IngressPathRowErrors,
} from '@/lib/ingressPaths';
import { cn, normalizeIngressPath, safeRandom } from '@/lib/utils';

interface IngressPathsFormProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly onSaved?: () => void;
}

interface PathRowProps {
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

const PathRow = ({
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
      className={cn(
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
            className={cn(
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
          className={cn(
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
          className={cn(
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
          className={cn(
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
          className={cn(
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

const createRowId = (): string => safeRandom().toString(36).slice(2, 9);

const createInitialRows = (selectedNode: any, serviceNames: string[], getServicePort: (name: string) => number): IngressPathRule[] => {
  const existing = selectedNode?.data?.ingressPaths;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const primaryService = selectedNode?.data?.backendServiceName || serviceNames[0] || '';
  return [
    {
      id: createRowId(),
      path: selectedNode?.data?.ingressPath || '/',
      pathType: 'Prefix',
      serviceName: primaryService,
      servicePort: Number(selectedNode?.data?.servicePort || getServicePort(primaryService)),
    },
  ];
};

/**
 * Path-rule editor embedded in the Paths tab of the Ingress Settings modal.
 * Edits stay local until "Save Paths" is pressed.
 */
export const IngressPathsForm = ({ selectedNode, performUpdate, onSaved }: IngressPathsFormProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const { clusterIpServices, availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const [rows, setRows] = useState<IngressPathRule[]>([]);
  const [savedRows, setSavedRows] = useState<IngressPathRule[]>([]);

  const getServicePort = (name: string): number => {
    const matched = clusterIpServices.find(
      (candidate) => ((candidate.data?.label as string) || candidate.id) === name
    );
    return Number(matched?.data?.port) || 80;
  };

  useEffect(() => {
    const initialRows = createInitialRows(selectedNode, availableServiceNames, getServicePort);
    setRows(initialRows);
    setSavedRows(initialRows);
  }, [selectedNode?.id]);

  const duplicates = getDuplicateIngressPaths(rows);
  const rowErrors = rows.map((row) => getIngressPathRowErrors(row, availableServiceNames));
  const hasErrors = rowErrors.some((errors) => Boolean(errors.path || errors.port || errors.service));
  const isBlocked = rows.length === 0 || duplicates.size > 0 || hasErrors;
  const isDirty = haveIngressPathsChanged(rows, savedRows);

  const handleUpdate = (id: string, updates: Partial<IngressPathRule>) => {
    const resolved =
      updates.serviceName !== undefined && updates.servicePort === undefined
        ? { ...updates, servicePort: getServicePort(updates.serviceName || '') }
        : updates;
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...resolved } : row)));
  };

  const handleDelete = (id: string) => {
    setRows((previous) => previous.filter((row) => row.id !== id));
  };

  const handleAdd = () => {
    const defaultService = availableServiceNames[0] || '';
    setRows((previous) => [
      ...previous,
      {
        id: createRowId(),
        path: `/path-${previous.length + 1}`,
        pathType: 'Prefix',
        serviceName: defaultService,
        servicePort: getServicePort(defaultService),
      },
    ]);
  };

  const handleSave = () => {
    if (isBlocked) return;
    const normalized = rows.map((row, index) => ({
      ...row,
      path: normalizeIngressPath(row.path),
      pathType: row.pathType || 'Prefix',
      servicePort: Number(row.servicePort),
      id: row.id || `ingress-path-${index}`,
    }));
    setRows(normalized);
    setSavedRows(normalized);
    performUpdate({
      ingressPaths: normalized,
      ingressPath: normalized[0].path,
      backendServiceName: normalized[0].serviceName,
      servicePort: normalized[0].servicePort,
    });
    onSaved?.();
  };

  return (
    <div className="space-y-3" data-testid="ingress-paths-form">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-slate-400 flex items-center gap-1.5">
          <Route size={14} className="text-rose-400" />
          Define URL paths and their backend ClusterIP services.
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-rose-500/40 text-rose-400 text-xs font-mono hover:bg-rose-500/10"
        >
          <Plus size={14} /> Add Path
        </button>
      </div>

      {duplicates.size > 0 && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-400 text-xs">
          <AlertTriangle size={14} className="shrink-0" />
          <span>Duplicate path detected. Each path on the same host must be unique.</span>
        </div>
      )}

      {rows.map((row, index) => (
        <PathRow
          key={`ingress-path-${row.id}`}
          row={row}
          index={index}
          colorMode={colorMode}
          serviceNames={availableServiceNames}
          errors={rowErrors[index]}
          canDelete={rows.length > 1}
          isDuplicate={duplicates.has(normalizeIngressPath(row.path || '/'))}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
        />
      ))}

      <div className="flex items-center justify-end gap-3">
        {isDirty && (
          <span data-testid="ingress-paths-dirty" className="text-[10px] text-amber-400">
            Unsaved changes
          </span>
        )}
        <button
          type="button"
          disabled={isBlocked}
          onClick={handleSave}
          className={cn(
            'px-4 py-1.5 rounded-lg text-xs font-semibold text-white shadow-md transition-all',
            isBlocked
              ? 'bg-slate-700 opacity-50 cursor-not-allowed'
              : 'bg-rose-600 hover:bg-rose-500 cursor-pointer'
          )}
        >
          Save Paths
        </button>
      </div>
    </div>
  );
};
