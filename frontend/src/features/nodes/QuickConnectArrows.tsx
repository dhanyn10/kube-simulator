import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useQuickConnect } from './useQuickConnect';

interface QuickConnectArrowsProps {
  nodeId: string;
  color?: string;
}

/**
 * Floating arrows for quick-connect (directional connect buttons with start handle positions).
 */
export const QuickConnectArrows = ({ nodeId, color = 'blue' }: QuickConnectArrowsProps) => {
  const { arrowStyle, handleConnect } = useQuickConnect(nodeId, color);

  return (
    <>
      <button
        type="button"
        aria-label="Connect Top"
        title="Connect Top"
        className={classNames(arrowStyle, "-top-6 left-1/2 -translate-x-1/2")}
        onClick={handleConnect('top')}
        onKeyDown={handleConnect('top')}
      >
        <ChevronUp size={14} />
      </button>
      <button
        type="button"
        aria-label="Connect Right"
        title="Connect Right"
        className={classNames(arrowStyle, "-right-6 top-1/2 -translate-y-1/2")}
        onClick={handleConnect('right')}
        onKeyDown={handleConnect('right')}
      >
        <ChevronRight size={14} />
      </button>
      <button
        type="button"
        aria-label="Connect Bottom"
        title="Connect Bottom"
        className={classNames(arrowStyle, "-bottom-6 left-1/2 -translate-x-1/2")}
        onClick={handleConnect('bottom')}
        onKeyDown={handleConnect('bottom')}
      >
        <ChevronDown size={14} />
      </button>
      <button
        type="button"
        aria-label="Connect Left"
        title="Connect Left"
        className={classNames(arrowStyle, "-left-6 top-1/2 -translate-y-1/2")}
        onClick={handleConnect('left')}
        onKeyDown={handleConnect('left')}
      >
        <ChevronLeft size={14} />
      </button>
    </>
  );
};
