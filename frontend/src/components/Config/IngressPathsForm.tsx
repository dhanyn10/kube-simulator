import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Route, Server, Trash2 } from 'lucide-react';
import { useFlowStore } from '@/store';
import { IngressPathRule } from '@/types';
import { getDuplicateIngressPaths, resolveIngressClusterIpServices } from '@/lib/ingressPaths';
import { cn, normalizeIngressPath, safeRandom } from '@/lib/utils';

interface IngressPathsFormProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

interface PathRowProps {
  readonly row: IngressPathRule;
  readonly index: number;
  readonly colorMode: 'dark' | 'light';
  readonly serviceNames: string[];
  readonly canDelete: boolean;
  readonly isDuplicate: boolean;
  readonly onUpdate: (id: string, updates: Partial<IngressPathRule>) => void;
  readonly onDelete: (id: string) => void;
}

const getInputClass = (colorMode: 'dark' | 'light', isDuplicate = false): string => {
  if (isDuplicate) {
    return colorMode === 'dark'
      ? 'bg-slate-950 border-amber-500/80 text-amber-200 focus:border-amber-400'
      : 'bg-amber-50/40 border-amber-500 text-slate-900 focus:border-amber-600';
  }
  return colorMode === 'dark'
    ? 'bg-slate-950 border-slate-700 text-slate-100 focus:border-rose-500'
    : 'bg-white border-slate-300 text-slate-900 focus:border-rose-500';
};

const PathRow = ({
  row,
  index,
  colorMode,
  serviceNames,
  canDelete,
  isDuplicate,
  onUpdate,
  onDelete,
}: PathRowProps) => {
  const pathType = row.pathType || 'Prefix';
  const nextPathType = pathType === 'Prefix' ? 'Exact' : 'Prefix';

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
          className={cn(
            'w-full px-3 py-1.5 rounded-md border text-xs font-mono transition-colors',
            getInputClass(colorMode, isDuplicate)
          )}
        />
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
          className={cn(
            'w-full px-3 py-1.5 rounded-md border text-xs font-mono transition-colors cursor-pointer',
            getInputClass(colorMode)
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
          value={row.servicePort || 80}
          onChange={(event) => onUpdate(row.id, { servicePort: Number(event.target.value) || 80 })}
          className={cn(
            'w-full px-3 py-1.5 rounded-md border text-xs font-mono transition-colors',
            getInputClass(colorMode)
          )}
        />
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

/**
 * Path-rule editor embedded in the Paths tab of the Ingress Settings modal.
 * Edits stay local until "Save Paths" is pressed.
 */
export const IngressPathsForm = ({ selectedNode, performUpdate }: IngressPathsFormProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const nodes = useFlowStore((state) => state.nodes);
  const { clusterIpServices, availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const [rows, setRows] = useState<IngressPathRule[]>([]);

  const getServicePort = (name: string): number => {
    const matched = clusterIpServices.find(
      (candidate) => ((candidate.data?.label as string) || candidate.id) === name
    );
    return Number(matched?.data?.port) || 80;
  };

  useEffect(() => {
    const existing = selectedNode?.data?.ingressPaths;
    if (Array.isArray(existing) && existing.length > 0) {
      setRows(existing);
      return;
    }
    const primaryPath = selectedNode?.data?.ingressPath || '/';
    const primaryService = selectedNode?.data?.backendServiceName || availableServiceNames[0] || '';
    const primaryPort = Number(selectedNode?.data?.servicePort || getServicePort(primaryService));
    setRows([
      {
        id: createRowId(),
        path: primaryPath,
        pathType: 'Prefix',
        serviceName: primaryService,
        servicePort: primaryPort,
      },
    ]);
  }, [selectedNode?.id]);

  const duplicates = getDuplicateIngressPaths(rows);
  const hasDuplicates = duplicates.size > 0;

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
    if (hasDuplicates || rows.length === 0) return;
    const normalized = rows.map((row) => ({
      ...row,
      path: normalizeIngressPath(row.path),
      pathType: row.pathType || 'Prefix',
    }));
    performUpdate({
      ingressPaths: normalized,
      ingressPath: normalized[0].path,
      backendServiceName: normalized[0].serviceName || selectedNode?.data?.backendServiceName,
      servicePort: normalized[0].servicePort || selectedNode?.data?.servicePort || 80,
    });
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

      {hasDuplicates && (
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
          canDelete={rows.length > 1}
          isDuplicate={duplicates.has(normalizeIngressPath(row.path || '/'))}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
        />
      ))}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={hasDuplicates || rows.length === 0}
          onClick={handleSave}
          className={cn(
            'px-4 py-1.5 rounded-lg text-xs font-semibold text-white shadow-md transition-all',
            hasDuplicates || rows.length === 0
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
