import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Route } from 'lucide-react';
import { useFlowStore } from '@/store';
import { IngressPathRule } from '@/types';
import {
  getDuplicateIngressPaths,
  getIngressPathRowErrors,
  haveIngressPathsChanged,
  resolveIngressClusterIpServices,
} from '@/features/config/ingressPaths';
import { classNames, normalizeIngressPath } from '@/lib/utils';
import { PathRow } from './IngressPathRow';
import { createInitialRows, createRowId } from './ingressPathsFormHelpers';

interface IngressPathsFormProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
  readonly onSaved?: () => void;
}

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
          className={classNames(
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
