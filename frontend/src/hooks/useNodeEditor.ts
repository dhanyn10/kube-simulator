import { useState, useEffect, useRef, useCallback } from 'react';
import type { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import { sanitizeSlug } from '@/lib/utils';
import {
  ensureUniqueResourceName,
  resolveTargetInfo,
  sanitizeResourceNameDraft,
} from '@/features/nodes/nodeUtils';

const EMPTY_NODES: Node[] = [];

/** Options for the inline node rename hook. */
export interface UseNodeRenameOptions {
  nodeId?: string;
  type?: string;
  parentId?: string;
}

/** Hook providing inline rename state and handlers. */
export const useNodeRename = (
  initialLabel: string,
  onRename?: (newName: string) => void,
  options?: UseNodeRenameOptions
) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(initialLabel);
  const inputRef = useRef<HTMLInputElement>(null);
  const nodes = useFlowStore((state) => (isEditing ? state.nodes : EMPTY_NODES));

  useEffect(() => {
    if (!isEditing) {
      setEditValue(initialLabel);
    }
  }, [initialLabel, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleRename = useCallback(() => {
    setIsEditing(false);
    const cleanValue = sanitizeSlug(editValue.trim());
    if (!cleanValue) {
      setEditValue(initialLabel);
      return;
    }

    let finalName = cleanValue;
    if (options?.nodeId) {
      const { type, parentId, excludeId } = resolveTargetInfo(
        options.nodeId,
        nodes,
        options.type,
        options.parentId
      );
      finalName = ensureUniqueResourceName(cleanValue, type, parentId, nodes, excludeId);
    }

    if (finalName && finalName !== initialLabel) {
      onRename?.(finalName);
    } else {
      setEditValue(initialLabel);
    }
  }, [editValue, initialLabel, onRename, options?.nodeId, options?.type, options?.parentId, nodes]);

  const onKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      handleRename();
    } else if (event.key === 'Escape') {
      setIsEditing(false);
      setEditValue(initialLabel);
    }
  }, [handleRename, initialLabel]);

  return {
    isEditing,
    setIsEditing,
    editValue,
    setEditValue: (nextValue: string) => setEditValue(sanitizeResourceNameDraft(nextValue)),
    inputRef,
    handleRename,
    onKeyDown,
    isDuplicate: false,
    errorMessage: ''
  };
};

/** Hook providing resize state and handlers for a node. */
export const useNodeResize = (id: string, type: string) => {
  const onNodeResize = useFlowStore((state) => state.onNodeResize);
  const onNodeResizeStop = useFlowStore((state) => state.onNodeResizeStop);

  const handleNodeResize = useCallback((event: any, params: any) => {
    onNodeResize(event, { id, type, ...params });
  }, [id, type, onNodeResize]);

  const handleNodeResizeStop = useCallback((event: any, params: any) => {
    onNodeResizeStop(event, { id, ...params });
  }, [id, onNodeResizeStop]);

  return {
    handleNodeResize,
    handleNodeResizeStop
  };
};
