import React, { useState, useMemo } from 'react';
import { Search, Edit2, Trash2 } from 'lucide-react';
import { Modal } from '@/features/ui/Modal';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { K8sConfigMapItem, K8sHpaItem, K8sNodeData, K8sResourceLimitItem, K8sResourceType, K8sSecretItem, K8sVpaItem } from '@/types';
import {
  OverviewItem,
  extractAllOverviewItems,
  filterOverviewItems,
  getResourceOverviewMeta,
} from '@/features/workload/attachedResourceOverviewHelpers';
import { removeConfigMapFromLocal } from '@/storage/configMapStorage';
import { removeSecretFromLocal } from '@/storage/secretStorage';
import { deleteResourceLimitLibraryItem, detachResourceLimitItem } from '@/features/workload/resourceLimitItemActions';
import { ItemDetailSection } from './attachedResourceOverviewDetails';
import { AttachedResourceOverviewFooter } from './attachedResourceOverviewFooter';

export interface AttachedResourceOverviewModalProps {
  readonly type: K8sResourceType | null;
  readonly onClose: () => void;
}

/**
 * Modal showing a detailed overview of a single attached resource (ConfigMap, Secret,
 * Role, HPA, or ResourceLimit) with search + per-resource detail views.
 *
 * @param props - `AttachedResourceOverviewModalProps` (type, onClose).
 * @returns Modal JSX.
 */
export const AttachedResourceOverviewModal: React.FC<AttachedResourceOverviewModalProps> = ({
  type,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const nodes = useFlowStore((state) => state.nodes);
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const addLog = useFlowStore((state) => state.addLog);
  const savedConfigMaps = useFlowStore((state) => state.savedConfigMaps);
  const deleteSavedConfigMap = useFlowStore((state) => state.deleteSavedConfigMap);
  const savedSecrets = useFlowStore((state) => state.savedSecrets);
  const deleteSavedSecret = useFlowStore((state) => state.deleteSavedSecret);
  const savedHpas = useFlowStore((state) => state.savedHpas);
  const deleteSavedHpa = useFlowStore((state) => state.deleteSavedHpa);
  const savedVpas = useFlowStore((state) => state.savedVpas);
  const deleteSavedVpa = useFlowStore((state) => state.deleteSavedVpa);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);

  const setConfigMapModalTargetNode = useFlowStore((state) => state.setConfigMapModalTargetNode);
  const setSecretModalTargetNode = useFlowStore((state) => state.setSecretModalTargetNode);
  const setRoleModalTargetNode = useFlowStore((state) => state.setRoleModalTargetNode);
  const setHpaModalTargetNode = useFlowStore((state) => state.setHpaModalTargetNode);
  const setVpaModalTargetNode = useFlowStore((state) => state.setVpaModalTargetNode);
  const setResourceLimitModalTargetNode = useFlowStore((state) => state.setResourceLimitModalTargetNode);

  const savedResources = useMemo(() => {
    if (type === 'Secret') return savedSecrets;
    if (type === 'ConfigMap') return savedConfigMaps;
    if (type === 'HPA') return savedHpas;
    if (type === 'VPA') return savedVpas;
    if (type === 'ResourceLimit') return savedResourceLimits;
    return [];
  }, [type, savedSecrets, savedConfigMaps, savedHpas, savedVpas, savedResourceLimits]);
  const allItems = useMemo(
    () => (type
      ? extractAllOverviewItems(
          nodes,
          type,
          savedResources as (K8sConfigMapItem | K8sSecretItem | K8sHpaItem | K8sVpaItem | K8sResourceLimitItem)[]
        )
      : []),
    [nodes, type, savedResources]
  );
  const filteredItems = useMemo(
    () => (type ? filterOverviewItems(allItems, search, type) : []),
    [allItems, search, type]
  );

  if (!type) return null;

  const meta = getResourceOverviewMeta(type, allItems.length);

  const handleEdit = (item: OverviewItem) => {
    onClose();
    const targetPayload = {
      id: item.ownerNode.id,
      label: item.ownerNode.label,
      initialItem: item.rawItem,
    };

    if (type === 'ConfigMap') setConfigMapModalTargetNode(targetPayload);
    else if (type === 'Secret') setSecretModalTargetNode(targetPayload);
    else if (type === 'Role') setRoleModalTargetNode(targetPayload);
    else if (type === 'HPA') setHpaModalTargetNode(targetPayload);
    else if (type === 'VPA') setVpaModalTargetNode(targetPayload);
    else if (type === 'ResourceLimit') setResourceLimitModalTargetNode(targetPayload);
  };

  const handleDelete = (item: OverviewItem) => {
    if (type === 'ResourceLimit') {
      if (item.ownerNode.id === 'cluster-storage') {
        deleteResourceLimitLibraryItem(item.rawItem.id, item.name);
      } else {
        detachResourceLimitItem(item.ownerNode.id, item.rawItem.id, item.name);
      }
      return;
    }
    if (item.ownerNode.id !== 'cluster-storage') {
      const owner = nodes.find((n) => n.id === item.ownerNode.id);
      if (owner) {
        const currentList: any[] = (owner.data as K8sNodeData)?.[meta.resourceKey] || [];
        const updatedList = currentList.filter((x) => x.id !== item.rawItem.id);
        updateNodeData(item.ownerNode.id, { [meta.resourceKey]: updatedList });
        addLog(
          'info',
          `[Attached Resource] Removed ${meta.logResourceName} '${item.name}' from ${item.ownerNode.label}`,
          'UI'
        );
      }
    }
    if (type === 'ConfigMap') {
      void removeConfigMapFromLocal(item.rawItem.id);
      deleteSavedConfigMap(item.rawItem.id);
    } else if (type === 'Secret') {
      void removeSecretFromLocal(item.rawItem.id);
      deleteSavedSecret(item.rawItem.id);
    } else if (type === 'HPA') {
      deleteSavedHpa(item.rawItem.id);
    } else if (type === 'VPA') {
      deleteSavedVpa(item.rawItem.id);
    }
  };

  const footer = (
    <AttachedResourceOverviewFooter
      type={type}
      meta={meta}
      filteredCount={filteredItems.length}
      allCount={allItems.length}
      colorMode={colorMode}
      onClose={onClose}
      onAddConfigMap={() => {
        onClose();
        setConfigMapModalTargetNode({ id: 'cluster-storage', label: 'Cluster ConfigMap' });
      }}
      onAddSecret={() => {
        onClose();
        setSecretModalTargetNode({ id: 'cluster-storage', label: 'Cluster Secret' });
      }}
      onAddHpa={() => {
        onClose();
        setHpaModalTargetNode({ id: 'cluster-storage', label: 'Cluster HPA Profile' });
      }}
      onAddVpa={() => {
        onClose();
        setVpaModalTargetNode({ id: 'cluster-storage', label: 'Cluster VPA Profile' });
      }}
      onAddResourceLimit={() => {
        onClose();
        setResourceLimitModalTargetNode({ id: 'cluster-storage', label: 'Cluster Resource Limit' });
      }}
    />
  );

  return (
    <Modal
      isOpen={Boolean(type)}
      onClose={onClose}
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      iconColorClass={meta.iconColorClass}
      widthClass="w-full max-w-2xl"
      maxHeightClass="h-[75vh]"
      footer={footer}
    >
      <div className="space-y-3">
        <div className="relative">
          <Search
            size={14}
            className="search-input-icon"
          />
          <input
            type="text"
            placeholder={`Search ${meta.logResourceName}s by name, node, or values...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={classNames(
              "w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border outline-none transition-colors",
              colorMode === 'dark'
                ? "bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-500 focus:border-blue-500"
                : "bg-white border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-blue-500"
            )}
          />
        </div>

        {filteredItems.length === 0 ? (
          <div className="text-center py-10 px-4">
            <meta.icon size={36} className={classNames("mx-auto mb-2 opacity-30", meta.iconColorClass)} />
            <p className="text-xs text-slate-400 font-medium">{meta.emptyMessage}</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-1 custom-scrollbar">
            {filteredItems.map((item) => (
              <div
                key={`overview-item-${item.ownerNode.id}-${item.id}`}
                className={classNames(
                  "p-3 rounded-lg border transition-all flex items-start justify-between gap-3",
                  colorMode === 'dark'
                    ? "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                    : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                )}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={classNames("font-semibold text-xs truncate", isDark ? "text-slate-200" : "text-slate-800")}>
                      {item.name}
                    </span>
                    <span
                      className={classNames(
                        "text-[9px] badge-chip font-medium",
                        meta.badgeBgColorClass
                      )}
                    >
                      Attached to: {item.ownerNode.label} ({item.ownerNode.type})
                    </span>
                  </div>
                  <ItemDetailSection type={type} item={item.rawItem} isDark={isDark} />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title={`Edit ${meta.logResourceName} ${item.name}`}
                    onClick={() => handleEdit(item)}
                    className="p-1.5 rounded hover:bg-blue-500/10 text-slate-400 hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    title={`Delete ${meta.logResourceName} ${item.name}`}
                    onClick={() => handleDelete(item)}
                    className="p-1.5 rounded hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
