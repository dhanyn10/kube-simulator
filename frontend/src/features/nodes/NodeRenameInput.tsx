import { AlertCircle } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { sanitizeResourceNameDraft } from './nodeNamingHelpers';

interface NodeRenameInputProps {
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  editValue: string;
  setEditValue: (value: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  handleRename: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  colorMode: string;
  label: string;
  className?: string;
  inputClassName?: string;
  buttonClassName?: string;
  errorMessage?: string;
}

/**
 * Inline editable input + save button for node rename (with validation error display).
 */
export const NodeRenameInput = ({
  isEditing,
  setIsEditing,
  editValue,
  setEditValue,
  inputRef,
  handleRename,
  onKeyDown,
  colorMode,
  label,
  className = "",
  inputClassName = "",
  buttonClassName = "",
  errorMessage = ""
}: NodeRenameInputProps) => {
  if (isEditing) {
    return (
      <div className="relative flex flex-col min-w-0">
        <input
          ref={inputRef}
          value={editValue}
          onChange={(e) => setEditValue(sanitizeResourceNameDraft(e.target.value))}
          onBlur={handleRename}
          onKeyDown={(e) => {
            e.stopPropagation();
            onKeyDown(e);
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={classNames(
            "nodrag nopan nowheel text-xs font-mono font-bold px-1 py-0.5 rounded border outline-none w-full relative z-50",
            colorMode === 'dark' ? "bg-slate-900 text-slate-100 border-blue-500" : "bg-slate-50 text-slate-900 border-blue-400",
            errorMessage && "!border-rose-500 !text-rose-500 dark:!text-rose-400 focus:!border-rose-500 ring-1 ring-rose-500/30",
            inputClassName,
            className
          )}
        />
        {errorMessage && (
          <div
            data-testid="canvas-duplicate-name-error"
            className="node-name-error-tooltip dark:bg-rose-950 dark:border dark:border-rose-800 animate-in fade-in zoom-in-95 duration-100"
          >
            <AlertCircle size={10} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={classNames(
        "text-xs font-mono font-bold truncate cursor-text text-left border-none bg-transparent p-0 outline-none focus:ring-1 focus:ring-blue-500/50 rounded w-full",
        colorMode === 'dark' ? "text-slate-100" : "text-slate-900",
        buttonClassName,
        className
      )}
      onDoubleClick={() => setIsEditing(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setIsEditing(true);
        }
      }}
      title={`Double click to rename: ${label}`}
      aria-label={`Rename ${label}`}
    >
      {label}
    </button>
  );
};
