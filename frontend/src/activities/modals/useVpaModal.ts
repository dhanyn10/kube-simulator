import { useCallback, useEffect, useState } from 'react';
import { K8sVpaItem, VpaUpdateMode } from '@/types';
import { sanitizeSlug } from '@/lib/utils';
import { createVpaItemId } from '@/activities/config/vpaItemActions';

/**
 * Form state and save logic for the VPA modal (mirrors `useHpaModal`).
 * Loads a recorded profile into the form or a blank template when null.
 */
export function useVpaModal(
  isOpen: boolean,
  targetNodeId: string | null,
  initialVpa: K8sVpaItem | null | undefined,
  onSave: (vpaItem: K8sVpaItem) => void,
  onClose: () => void
) {
  const [vpaName, setVpaName] = useState<string>('app-vpa');
  const [updateMode, setUpdateMode] = useState<VpaUpdateMode>('Off');
  const [editingItemId, setEditingItemId] = useState<string | undefined>(undefined);

  const loadVpa = useCallback((vpa: K8sVpaItem | null | undefined) => {
    if (vpa) {
      setEditingItemId(vpa.id);
      setVpaName(vpa.name || 'app-vpa');
      setUpdateMode(vpa.updateMode || 'Off');
      return;
    }
    setEditingItemId(undefined);
    const randomSuffix = globalThis.crypto?.randomUUID?.().split('-')[0] ?? String(Date.now());
    setVpaName(`vpa-${randomSuffix}`);
    setUpdateMode('Off');
  }, []);

  useEffect(() => {
    if (isOpen) loadVpa(initialVpa);
  }, [initialVpa, isOpen, targetNodeId, loadVpa]);

  const handleSave = () => {
    const item: K8sVpaItem = {
      id: editingItemId || createVpaItemId(),
      name: sanitizeSlug(vpaName) || 'unnamed-vpa',
      updateMode,
    };
    onSave(item);
    onClose();
  };

  return {
    vpaName,
    setVpaName,
    updateMode,
    setUpdateMode,
    handleSave,
    loadVpa,
    editingItemId,
  };
}
