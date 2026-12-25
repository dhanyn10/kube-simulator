import { useCallback, useRef, useState } from 'react';
import { ArrowDownLeft, Square, X } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { getBackendGateway } from '@/gateway';
import { isWailsDesktop } from '@/gateway/mocks';

interface TrafficProfileDetachedActionsProps {
  readonly isDark: boolean;
  readonly onAttach?: () => void;
  readonly onClose: () => void;
}

interface PopupWindowLike {
  readonly screenX?: number;
  readonly screenY?: number;
  readonly outerWidth?: number;
  readonly outerHeight?: number;
  moveTo?: (x: number, y: number) => void;
  resizeTo?: (width: number, height: number) => void;
  readonly screen?: {
    readonly width: number;
    readonly height: number;
    readonly availWidth?: number;
    readonly availHeight?: number;
    readonly availLeft?: number;
    readonly availTop?: number;
  };
}

interface SavedPopupBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Window actions for the detached Internet Connection Profile header:
 * attach back to the main window, maximize/restore, and close.
 */
export const TrafficProfileDetachedActions = ({
  isDark,
  onAttach,
  onClose,
}: TrafficProfileDetachedActionsProps) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const savedBoundsRef = useRef<SavedPopupBounds | null>(null);

  const togglePopupBounds = useCallback((maximize: boolean) => {
    const popup = globalThis as unknown as PopupWindowLike;
    if (typeof popup.moveTo !== 'function' || typeof popup.resizeTo !== 'function' || !popup.screen) {
      return;
    }
    try {
      if (maximize) {
        savedBoundsRef.current = {
          x: popup.screenX ?? 0,
          y: popup.screenY ?? 0,
          width: popup.outerWidth ?? 0,
          height: popup.outerHeight ?? 0,
        };
        // Expand height only to the usable screen height, keeping the window's
        // current horizontal position and width.
        popup.moveTo(
          popup.screenX ?? popup.screen.availLeft ?? 0,
          popup.screen.availTop ?? 0
        );
        popup.resizeTo(
          popup.outerWidth || popup.screen.availWidth || popup.screen.width,
          popup.screen.availHeight || popup.screen.height
        );
        return;
      }
      const saved = savedBoundsRef.current;
      if (saved) {
        popup.moveTo(saved.x, saved.y);
        popup.resizeTo(saved.width, saved.height);
      }
    } catch {
      // Popup resizing can be blocked by the browser; the gateway fallback still runs.
    }
  }, []);

  const handleMaximize = useCallback(() => {
    const nextMaximized = !isMaximized;
    void getBackendGateway().maximizeWindow();
    // Native Wails windows handle maximize themselves; browser popups need
    // explicit bounds. Calling moveTo/resizeTo inside a Wails webview conflicts
    // with ToggleMaximise and can leave the detached window blank.
    if (!isWailsDesktop()) {
      togglePopupBounds(nextMaximized);
    }
    setIsMaximized(nextMaximized);
  }, [isMaximized, togglePopupBounds]);

  const actionClass = classNames(
    'px-2 py-1 rounded flex items-center gap-1 text-[11px] font-medium transition-colors',
    isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
  );

  return (
    <div style={{ '--wails-draggable': 'none' } as React.CSSProperties} className="flex items-center gap-1">
      <button
        type="button"
        onClick={onAttach}
        data-testid="attach-traffic-profile-btn"
        title="Attach to Main Window"
        aria-label="Attach to Main Window"
        className={actionClass}
      >
        <ArrowDownLeft size={13} />
        <span>Attach</span>
      </button>
      <button
        type="button"
        onClick={handleMaximize}
        data-testid="maximize-traffic-profile-window-btn"
        title={isMaximized ? 'Restore Internet Connection Profile Window' : 'Maximize Internet Connection Profile Window'}
        aria-label={isMaximized ? 'Restore Internet Connection Profile Window' : 'Maximize Internet Connection Profile Window'}
        className={actionClass}
      >
        <Square size={12} className="pointer-events-none" />
      </button>
      <button
        type="button"
        onClick={onClose}
        data-testid="close-traffic-profile-window-btn"
        title="Close Internet Connection Profile"
        aria-label="Close Internet Connection Profile"
        className={classNames(
          'p-1 rounded transition-colors text-slate-400 hover:text-rose-500',
          isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
        )}
      >
        <X size={14} />
      </button>
    </div>
  );
};
