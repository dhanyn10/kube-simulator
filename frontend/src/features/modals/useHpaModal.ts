import { useState, useEffect, useCallback } from 'react';
import { K8sHpaItem } from '@/types';
import { sanitizeSlug } from '@/lib/utils';
import {
  HPA_DEFAULT_MAX_REPLICAS,
  HPA_DEFAULT_MIN_REPLICAS,
  HPA_DEFAULT_TARGET_CPU,
} from '@/features/workload/hpaConfig';

/**
 * Custom hook managing form state and saving logic for HPA modal.
 *
 * @param isOpen Modal open state
 * @param targetNodeId Target node ID
 * @param initialHpa Initial HPA item if editing
 * @param onSave Callback when saving HPA item
 * @param onClose Callback to close modal
 * @returns State properties and save handler
 */
export function useHpaModal(
  isOpen: boolean,
  targetNodeId: string | null,
  initialHpa: K8sHpaItem | null | undefined,
  onSave: (hpaItem: K8sHpaItem) => void,
  onClose: () => void
) {
  const [hpaName, setHpaName] = useState<string>('app-hpa');
  const [minReplicas, setMinReplicas] = useState<number>(HPA_DEFAULT_MIN_REPLICAS);
  const [maxReplicas, setMaxReplicas] = useState<number>(HPA_DEFAULT_MAX_REPLICAS);
  const [targetCPU, setTargetCPU] = useState<number>(HPA_DEFAULT_TARGET_CPU);
  const [targetMemory, setTargetMemory] = useState<number | undefined>(undefined);
  const [editingItemId, setEditingItemId] = useState<string | undefined>(undefined);

  /** Loads a recorded profile into the form, or a blank template when null. */
  const loadHpa = useCallback((hpa: K8sHpaItem | null | undefined) => {
    if (hpa) {
      setEditingItemId(hpa.id);
      setHpaName(hpa.name || 'app-hpa');
      setMinReplicas(hpa.minReplicas ?? HPA_DEFAULT_MIN_REPLICAS);
      setMaxReplicas(hpa.maxReplicas ?? HPA_DEFAULT_MAX_REPLICAS);
      setTargetCPU(hpa.targetCPU ?? HPA_DEFAULT_TARGET_CPU);
      setTargetMemory(hpa.targetMemory);
      return;
    }
    setEditingItemId(undefined);
    const randomSuffix = crypto.randomUUID().split('-')[0];
    setHpaName(`hpa-${randomSuffix}`);
    setMinReplicas(HPA_DEFAULT_MIN_REPLICAS);
    setMaxReplicas(HPA_DEFAULT_MAX_REPLICAS);
    setTargetCPU(HPA_DEFAULT_TARGET_CPU);
    setTargetMemory(undefined);
  }, []);

  useEffect(() => {
    if (isOpen) loadHpa(initialHpa);
  }, [initialHpa, isOpen, targetNodeId, loadHpa]);

  const handleSave = () => {
    const minVal = Math.max(1, Number(minReplicas) || 1);
    // An empty max field must not silently restore the creation default.
    const maxVal = Math.max(minVal, Number(maxReplicas) || minVal);
    const cpuVal = Math.min(100, Math.max(1, Number(targetCPU) || HPA_DEFAULT_TARGET_CPU));
    const memVal =
      targetMemory !== undefined && targetMemory !== null && targetMemory > 0
        ? Math.min(100, Math.max(1, Number(targetMemory)))
        : undefined;

    const hpaItem: K8sHpaItem = {
      id: editingItemId || `hpa-${Date.now()}-${crypto.randomUUID().split('-')[0]}`,
      name: sanitizeSlug(hpaName) || 'unnamed-hpa',
      minReplicas: minVal,
      maxReplicas: maxVal,
      targetCPU: cpuVal,
      ...(memVal !== undefined ? { targetMemory: memVal } : {})
    };
    onSave(hpaItem);
    onClose();
  };

  return {
    hpaName,
    setHpaName,
    minReplicas,
    setMinReplicas,
    maxReplicas,
    setMaxReplicas,
    targetCPU,
    setTargetCPU,
    targetMemory,
    setTargetMemory,
    handleSave,
    loadHpa,
    editingItemId
  };
}
