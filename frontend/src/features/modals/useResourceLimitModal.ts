import { useState, useEffect, useCallback } from 'react';
import { K8sResourceLimitItem } from '@/types';
import { useFlowStore } from '@/store';
import { parseCPU, parseMemory, generateRandomHash } from '@/lib/utils';
import {
  normalizeResourceLimitItem,
  parseCpuQuantity,
  parseMemoryQuantity,
} from '@/features/workload/resourceLimitItems';

/**
 * Custom hook managing form state, QoS validation, and saving logic for Resource Limit modal.
 */
export const useResourceLimitModal = (
  isOpen: boolean,
  _targetNodeId: string | null,
  initialResourceLimit: K8sResourceLimitItem | null | undefined,
  onSave: (resItem: K8sResourceLimitItem) => void,
  onClose: () => void
) => {
  const addLog = useFlowStore((state) => state.addLog);
  const savedResourceLimits = useFlowStore((state) => state.savedResourceLimits);

  const [name, setName] = useState('');
  const [cpuRequest, setCpuRequest] = useState('500m');
  const [cpuLimit, setCpuLimit] = useState('1000m');
  const [memoryRequest, setMemoryRequest] = useState('256Mi');
  const [memoryLimit, setMemoryLimit] = useState('512Mi');
  const [editingItemId, setEditingItemId] = useState<string | undefined>(undefined);

  /** Loads a recorded profile into the form, or a blank template when null. */
  const loadResourceLimit = useCallback((limit: K8sResourceLimitItem | null | undefined) => {
    if (limit) {
      const normalized = normalizeResourceLimitItem(limit);
      setEditingItemId(normalized.id);
      setName(normalized.name);
      setCpuRequest(normalized.cpuRequest || '500m');
      setCpuLimit(normalized.cpuLimit || '1000m');
      setMemoryRequest(normalized.memoryRequest || '256Mi');
      setMemoryLimit(normalized.memoryLimit || '512Mi');
      return;
    }
    setEditingItemId(undefined);
    setName(`res-limit-${generateRandomHash(8)}`);
    setCpuRequest('500m');
    setCpuLimit('1000m');
    setMemoryRequest('256Mi');
    setMemoryLimit('512Mi');
  }, []);

  useEffect(() => {
    if (isOpen) loadResourceLimit(initialResourceLimit);
  }, [isOpen, initialResourceLimit, loadResourceLimit]);

  const handleCpuLimitChange = (newLimit: string) => {
    setCpuLimit(newLimit);
    if (parseCPU(newLimit) < parseCPU(cpuRequest)) {
      setCpuRequest(newLimit);
    }
  };

  const handleMemoryLimitChange = (newLimit: string) => {
    setMemoryLimit(newLimit);
    if (parseMemory(newLimit) < parseMemory(memoryRequest)) {
      setMemoryRequest(newLimit);
    }
  };

  const isCpuRequestOptionDisabled = (val: string) => {
    return parseCPU(val) > parseCPU(cpuLimit);
  };

  const isMemoryRequestOptionDisabled = (val: string) => {
    return parseMemory(val) > parseMemory(memoryLimit);
  };

  const parsedCpuReq = parseCPU(cpuRequest);
  const parsedCpuLim = parseCPU(cpuLimit);
  const parsedMemReq = parseMemory(memoryRequest);
  const parsedMemLim = parseMemory(memoryLimit);

  const isCpuInvalid = Boolean(cpuLimit && cpuRequest && parsedCpuReq > parsedCpuLim);
  const isMemoryInvalid = Boolean(memoryLimit && memoryRequest && parsedMemReq > parsedMemLim);
  const hasResourceError = isCpuInvalid || isMemoryInvalid;
  const normalizedName = name.trim();

  const quantityErrors = [
    { label: 'CPU request', result: parseCpuQuantity(cpuRequest) },
    { label: 'CPU limit', result: parseCpuQuantity(cpuLimit) },
    { label: 'Memory request', result: parseMemoryQuantity(memoryRequest) },
    { label: 'Memory limit', result: parseMemoryQuantity(memoryLimit) },
  ].filter((entry) => Boolean(entry.result.error));

  const hasDuplicateName = savedResourceLimits.some((item) =>
    item.id !== editingItemId &&
    item.name.trim().toLowerCase() === normalizedName.toLowerCase()
  );

  const getValidationError = (): string | null => {
    if (!normalizedName) return 'Resource Limit name cannot be empty.';
    if (hasDuplicateName) return `Resource Limit name "${normalizedName}" already exists.`;
    if (quantityErrors.length > 0) return `${quantityErrors[0].label}: ${quantityErrors[0].result.error}`;
    if (hasResourceError) return 'Resource requests must be less than or equal to limits.';
    return null;
  };

  const isFormInvalid = Boolean(getValidationError());

  const handleSave = () => {
    const error = getValidationError();
    if (error) {
      addLog('error', `Cannot save: ${error}`, 'UI');
      return;
    }

    const item: K8sResourceLimitItem = {
      id: editingItemId || `res-limit-${generateRandomHash(8)}`,
      name: normalizedName,
      cpuRequest,
      cpuLimit,
      memoryRequest,
      memoryLimit,
    };

    onSave(item);
    onClose();
  };

  return {
    name,
    setName,
    cpuRequest,
    setCpuRequest,
    cpuLimit,
    setCpuLimit: handleCpuLimitChange,
    memoryRequest,
    setMemoryRequest,
    memoryLimit,
    setMemoryLimit: handleMemoryLimitChange,
    isCpuRequestOptionDisabled,
    isMemoryRequestOptionDisabled,
    isCpuInvalid,
    isMemoryInvalid,
    hasResourceError,
    isFormInvalid,
    parsedCpuReq,
    parsedCpuLim,
    parsedMemReq,
    parsedMemLim,
    handleSave,
    loadResourceLimit,
    editingItemId,
  };
};
