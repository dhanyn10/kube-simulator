import { useState, useEffect } from 'react';
import { useFlowStore } from '@/store';
import { classNames, sanitizeSlug } from '@/lib/utils';
import { isDuplicateResourceName, resolveTargetInfo } from '@/features/nodes/nodeUtils';
import { AlertCircle } from 'lucide-react';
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
  const [validationState, setValidationState] = useState<'idle' | 'match_error'>('idle');
  const [validationMessage, setValidationMessage] = useState('');

  useEffect(() => {
    setLocalVal(value || '');
    setValidationState('idle');
    setValidationMessage('');
  }, [nodeId, value]);

  const checkCandidate = (raw: string): { clean: string; isDup: boolean; type: string } => {
    const clean = sanitizeSlug(raw);
    if (!clean) return { clean: '', isDup: false, type: '' };

    const { type, parentId, excludeId } = resolveTargetInfo(nodeId, nodes, targetType, targetParentId, excludeNodeId);
    const isDup = isDuplicateResourceName(clean, type, parentId, nodes, excludeId);
    return { clean, isDup, type };
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLocalVal(raw);

    const { clean, isDup, type } = checkCandidate(raw);
    if (isDup) {
      setValidationState('match_error');
      setValidationMessage(type === 'Namespace' ? 'Namespace already exists' : 'Name already exists');
      return;
    }

    setValidationState('idle');
    setValidationMessage('');

    if (!raw.endsWith('-') && !raw.endsWith(' ') && clean !== value) {
      onUpdate(clean);
    }
  };

  const handleBlur = () => {
    const { clean, isDup } = checkCandidate(localVal);
    if (!clean) {
      setLocalVal(value || '');
      setValidationState('idle');
      setValidationMessage('');
      return;
    }

    if (isDup) {
      // Like web password input: keep user's typed input, stay in error state, do NOT commit to store
      return;
    }

    setValidationState('idle');
    setValidationMessage('');

    if (clean !== value) {
      onUpdate(clean);
      setLocalVal(clean);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'Escape') {
      setLocalVal(value || '');
      setValidationState('idle');
      setValidationMessage('');
    }
  };

  const isMatchError = validationState === 'match_error';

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
        className={classNames(
          className,
          isMatchError && "!border-rose-500 focus:!border-rose-500 text-rose-500 dark:text-rose-400"
        )}
      />
      {isMatchError && (
        <span
          data-testid="duplicate-name-error"
          className="text-[10px] text-rose-500 dark:text-rose-400 font-medium mt-1 leading-tight flex items-center gap-1"
        >
          <AlertCircle size={11} className="shrink-0" />
          <span>{validationMessage}</span>
        </span>
      )}
    </div>
  );
};
