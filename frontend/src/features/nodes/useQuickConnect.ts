import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { isNodeAccessForbidden } from '@/features/iam/rbacNodeHelpers';
import { QuickConnectDirection } from '@/features/canvas/quickConnectHelpers';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

/**
 * Quick-connect affordance for a canvas node.
 *
 * @param nodeId - ID of the node rendering the connect arrows.
 * @param color - Tailwind color token used for the arrow styling (defaults to `'blue'`).
 * @returns `arrowStyle`, the arrow classes or `'hidden'` when unavailable, and
 * `handleConnect`, which builds a click/keyboard handler for a given direction.
 * @remarks Arrows are hidden and connections ignored for child Pods and for nodes
 * the active identity may not access. Keyboard activation only responds to
 * `Enter` and `Space`.
 */
export function useQuickConnect(nodeId: string, color: string = 'blue') {
  const onQuickConnect = useFlowStore((state) => state.onQuickConnect);
  const colorMode = useFlowStore((state) => state.colorMode);
  const { isForbidden, isChildPod } = useFlowStore(
    useShallow((state) => {
      const node = getNodeGraphIndex(state.nodes).getById(nodeId);
      return {
        isForbidden: isNodeAccessForbidden(state.activeIdentity, state.iamUsers || [], node?.type, node?.data, state.nodes),
        isChildPod: Boolean(node?.parentId || node?.data?.parentId),
      };
    })
  );

  let colorClasses = `bg-${color}-500/10 hover:bg-${color}-500/20 text-${color}-600 focus:ring-${color}-500/30`;
  if (colorMode === 'dark') {
    colorClasses = `bg-${color}-500/20 hover:bg-${color}-500/40 text-${color}-400 focus:ring-${color}-500/50`;
  }

  let arrowStyle = classNames(
    'absolute flex items-center justify-center w-5 h-5 rounded-full transition-all cursor-pointer opacity-0 group-hover:opacity-100 z-20 border-none outline-none focus:ring-2',
    colorClasses
  );

  if (isForbidden || isChildPod) {
    arrowStyle = 'hidden';
  }

  const handleConnect = (direction: QuickConnectDirection) => (event: React.MouseEvent | React.KeyboardEvent) => {
    event.stopPropagation();
    if (isForbidden || isChildPod) return;
    if ('key' in event && event.key !== 'Enter' && event.key !== ' ') return;
    onQuickConnect(nodeId, direction);
  };

  return { arrowStyle, handleConnect };
}
