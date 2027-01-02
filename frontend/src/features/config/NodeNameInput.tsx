import { useState, useEffect } from 'react';
import { useFlowStore } from '@/store';
import { classNames, sanitizeSlug } from '@/lib/utils';
import {
  ensureUniqueResourceName,
  isDuplicateResourceName,
  resolveTargetInfo,
  sanitizeResourceNameDraft,
} from '@/features/nodes/nodeUtils';
import { ConfigInput } from '@/features/ui/ConfigFieldControls';

interface NodeNameInputProps {
  nodeId: string;
  value: string;
  placeholder: string;
  className?: string;
  colorMode: string;
  onUpdate: (val: string) => void;
  targetType?: string;
  targetParentId?: string;
  excludeNodeId?: string;
}

/**
 * Renders a node name input bound to the canvas node id (via `updateNodeData`),
 * with optional target/exclude scope props used by name-uniqueness validation.
 *
 * @param props - `NodeNameInputProps` (nodeId, value, placeholder, className, colorMode, onUpdate, targetType?, targetParentId?, excludeNodeId?).
 * @returns Name input JSX.
 */
export const NodeNameInput = ({
  nodeId,
  value,
  placeholder,
  className = 'font-mono flex-1 min-w-0',
  colorMode,
  onUpdate,
  targetType,
  targetParentId,
  excludeNodeId,
}: NodeNameInputProps) => {
  const nodes = useFlowStore((state) => state.nodes);
  const [localVal, setLocalVal] = useState(value || '');

  useEffect(() => {
    setLocalVal(value || '');
  }, [nodeId, value]);

  const resolveNameScope = () =>
    resolveTargetInfo(nodeId, nodes, targetType, targetParentId, excludeNodeId);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const draft = sanitizeResourceNameDraft(e.target.value);
    setLocalVal(draft);
    if (!draft || draft.endsWith('-')) return;

    const clean = sanitizeSlug(draft);
    if (!clean) return;
    const { type, parentId, excludeId } = resolveNameScope();
    if (isDuplicateResourceName(clean, type, parentId, nodes, excludeId)) return;
    if (clean !== value) {
      onUpdate(clean);
    }
  };

  const handleBlur = () => {
    const clean = sanitizeSlug(localVal);
    if (!clean) {
      setLocalVal(value || '');
      return;
    }

    const { type, parentId, excludeId } = resolveNameScope();
    const uniqueName = ensureUniqueResourceName(localVal, type, parentId, nodes, excludeId);
    if (uniqueName !== value) {
      onUpdate(uniqueName);
    }
    setLocalVal(uniqueName);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'Escape') {
      setLocalVal(value || '');
    }
  };

  return (
    <div className="flex flex-col flex-1 min-w-0">
      <ConfigInput
        value={localVal}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        maxLength={63}
        colorMode={colorMode}
        className={classNames(className)}
      />
    </div>
  );
};
