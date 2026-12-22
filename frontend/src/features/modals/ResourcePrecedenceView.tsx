import React, { useState, useEffect, useMemo } from 'react';
import { Search, Settings, Lock } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { OverviewItem } from '@/features/workload/attachedResourceOverviewHelpers';
import {
  reorderItems,
  syncResourcePrecedenceOrder,
} from './configMapPrecedenceHelpers';
import {
  buildComponentGroups,
  filterComponentGroups,
  reorderItemsWithinComponent,
} from './resourcePrecedenceViewHelpers';
import type { ComponentGroup } from './resourcePrecedenceViewHelpers';
import { ComponentGroupCard } from './ResourcePrecedenceGroupCard';
import { useFlowStore } from '@/store/useFlowStore';
import { saveConfigMapsToLocal } from '@/storage/configMapStorage';
import { saveSecretsToLocal } from '@/storage/secretStorage';

export interface ResourcePrecedenceViewProps {
  readonly resourceType: 'ConfigMap' | 'Secret';
  readonly profileName: string;
  readonly items: readonly OverviewItem[];
  readonly isDark: boolean;
  readonly onEditItem: (item: OverviewItem) => void;
  readonly onDeleteItem: (item: OverviewItem) => void;
  readonly accentColor?: 'teal' | 'rose';
}

/**
 * Table-based precedence view of attached resources (higher-first order) with
 * edit/delete actions; used by Secret/ConfigMap/HPA list views.
 */
export const ResourcePrecedenceView: React.FC<ResourcePrecedenceViewProps> = ({
  resourceType,
  profileName,
  items,
  isDark,
  onEditItem,
  onDeleteItem,
  accentColor,
}) => {
  const isSecret = resourceType === 'Secret';
  const prefix = isSecret ? 'sec' : 'cm';
  const resolvedAccent = accentColor || (isSecret ? 'rose' : 'teal');

  const [orderedItems, setOrderedItems] = useState<OverviewItem[]>(() => [...items]);
  const [search, setSearch] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [activeDragCompId, setActiveDragCompId] = useState<string | null>(null);

  const nodes = useFlowStore((state) => state.nodes);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const setSavedConfigMaps = useFlowStore((state) => state.setSavedConfigMaps);
  const savedConfigMaps = useFlowStore((state) => state.savedConfigMaps);
  const setSavedSecrets = useFlowStore((state) => state.setSavedSecrets);
  const savedSecrets = useFlowStore((state) => state.savedSecrets);
  const addLog = useFlowStore((state) => state.addLog);

  useEffect(() => {
    setOrderedItems((prev) => {
      const prevIds = prev.map((x) => x.id).join(',');
      const currentIds = items.map((x) => x.id).join(',');
      if (prevIds !== currentIds || prev.length !== items.length) {
        return [...items];
      }
      const itemMap = new Map(items.map((it) => [it.id, it]));
      return prev.map((it) => itemMap.get(it.id)!);
    });
  }, [items]);

  const componentGroups = useMemo<ComponentGroup[]>(
    () => buildComponentGroups(orderedItems),
    [orderedItems]
  );

  const filteredGroups = useMemo<ComponentGroup[]>(
    () => filterComponentGroups(componentGroups, search),
    [componentGroups, search]
  );

  const handleMoveInComponent = (compId: string, fromIndex: number, toIndex: number) => {
    const targetGroup = componentGroups.find((g) => g.componentId === compId)!;

    const nextGroupItems = reorderItems(targetGroup.items, fromIndex, toIndex);
    const updatedOrdered = reorderItemsWithinComponent(orderedItems, compId, nextGroupItems);
    setOrderedItems(updatedOrdered);

    if (isSecret) {
      syncResourcePrecedenceOrder({
        resourceType: 'Secret',
        reorderedItems: updatedOrdered,
        nodes,
        updateNodeData,
        savedItems: savedSecrets,
        setSavedItems: setSavedSecrets,
        saveToLocal: saveSecretsToLocal,
        addLog,
      });
    } else {
      syncResourcePrecedenceOrder({
        resourceType: 'ConfigMap',
        reorderedItems: updatedOrdered,
        nodes,
        updateNodeData,
        savedItems: savedConfigMaps,
        setSavedItems: setSavedConfigMaps,
        saveToLocal: saveConfigMapsToLocal,
        addLog,
      });
    }
  };

  const handleDragStart = (e: React.DragEvent, compId: string, index: number) => {
    setActiveDragCompId(compId);
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({ compId, index }));
  };

  const handleDragOver = (e: React.DragEvent, compId: string, index: number) => {
    if (activeDragCompId !== compId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, compId: string, targetIndex: number) => {
    e.preventDefault();
    try {
      const payload = JSON.parse(e.dataTransfer.getData('text/plain'));
      if (payload?.compId === compId && typeof payload?.index === 'number' && payload.index !== targetIndex) {
        handleMoveInComponent(compId, payload.index, targetIndex);
      }
    } catch {
      if (activeDragCompId === compId && draggedIndex !== null && draggedIndex !== targetIndex) {
        handleMoveInComponent(compId, draggedIndex, targetIndex);
      }
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
    setActiveDragCompId(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
    setActiveDragCompId(null);
  };

  const isRose = resolvedAccent === 'rose';
  const EmptyIcon = isRose ? Lock : Settings;

  return (
    <div className="space-y-3" data-testid={`${resourceType.toLowerCase()}-precedence-view`}>

      {orderedItems.length > 2 && (
        <div className="relative">
          <Search size={14} className="search-input-icon" />
          <input
            type="text"
            placeholder={`Filter ${resourceType}s by ID, key, or value...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={classNames(
              "w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border outline-none transition-colors",
              isDark
                ? "bg-slate-900 border-slate-700 text-slate-200 placeholder:text-slate-500"
                : "bg-white border-slate-300 text-slate-800 placeholder:text-slate-400",
              isRose ? "focus:border-rose-500" : "focus:border-teal-500"
            )}
          />
        </div>
      )}

      <div className="space-y-4 max-h-[54vh] overflow-y-auto custom-scrollbar pr-1">
        {filteredGroups.length === 0 ? (
          <div
            className={classNames(
              "text-center py-12 px-4 rounded-xl border",
              isDark ? "border-slate-800 bg-slate-900/30" : "border-slate-200 bg-slate-50/50"
            )}
          >
            <EmptyIcon size={36} className={classNames("mx-auto mb-2.5 opacity-25", isRose ? "text-rose-400" : "text-teal-400")} />
            <p className="text-xs font-medium text-slate-400">
              {search.trim()
                ? `No ${resourceType}s match your filter.`
                : `No ${resourceType}s found in profile "${profileName}". Click "+ Add ${resourceType}" to create one.`}
            </p>
          </div>
        ) : (
          filteredGroups.map((group) => (
            <ComponentGroupCard
              key={`comp-card-${group.componentId}-${group.componentLabel}`}
              group={group}
              profileName={profileName}
              isDark={isDark}
              draggedIndex={draggedIndex}
              dragOverIndex={dragOverIndex}
              activeDragCompId={activeDragCompId}
              prefix={prefix}
              resourceType={resourceType}
              accentColor={resolvedAccent}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
              onMoveItem={handleMoveInComponent}
              onEditItem={onEditItem}
              onDeleteItem={onDeleteItem}
            />
          ))
        )}
      </div>
    </div>
  );
};
