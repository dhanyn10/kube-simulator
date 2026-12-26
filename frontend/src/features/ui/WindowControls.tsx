import { Minus, Square, X } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useWindowControls } from './useWindowControls';

interface WindowControlsProps {
  colorMode: string;
  onClose?: () => void;
}

/**
 * Window minimize/maximize/close buttons (browser-fallback mode) using `useWindowControls`.
 *
 * @param props - `WindowControlsProps` (colorMode, onClose?).
 * @returns Controls row JSX.
 */
export const WindowControls = ({ colorMode, onClose }: WindowControlsProps) => {
  const { handleMinimize, handleMaximize, handleClose } = useWindowControls();

  return (
    <div className="flex items-center wails-no-drag">
      <button
        type="button"
        aria-label="minimize"
        data-wml-window="Minimise"
        onClick={handleMinimize}
        onMouseDown={(event) => event.stopPropagation()}
        className={classNames(
          "wails-no-drag w-11 h-10 flex items-center justify-center transition-colors text-slate-500",
          colorMode === 'dark' ? "hover:bg-slate-800 hover:text-slate-200" : "hover:bg-slate-200 hover:text-slate-700"
        )}
      >
        <Minus size={16} className="pointer-events-none" />
      </button>
      <button
        type="button"
        aria-label="maximize"
        data-wml-window="ToggleMaximise"
        onClick={handleMaximize}
        onMouseDown={(event) => event.stopPropagation()}
        className={classNames(
          "wails-no-drag w-11 h-10 flex items-center justify-center transition-colors text-slate-500",
          colorMode === 'dark' ? "hover:bg-slate-800 hover:text-slate-200" : "hover:bg-slate-200 hover:text-slate-700"
        )}
      >
        <Square size={12} className="pointer-events-none" />
      </button>
      <button
        type="button"
        aria-label="close"
        data-wml-window={onClose ? undefined : "Close"}
        onClick={onClose || handleClose}
        onMouseDown={(event) => event.stopPropagation()}
        className="wails-no-drag w-11 h-10 flex items-center justify-center hover:bg-red-500 hover:text-white transition-colors text-slate-500"
      >
        <X size={18} className="pointer-events-none" />
      </button>
    </div>
  );
};
