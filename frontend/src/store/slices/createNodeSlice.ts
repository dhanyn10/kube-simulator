import { StateCreator } from 'zustand';
import { Node } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { K8sResourceType, K8sNodeData } from '@/types';

// Import modular handlers
import { nodeActions } from '@/features/nodes/nodeActions';
import { dragHandlers } from '@/features/nodes/nodeDragHandlers';
import { resizeHandlers } from '@/features/nodes/nodeResizeHandlers';
import { clipboardHandlers } from '@/features/nodes/nodeClipboardHandlers';

/** Node CRUD and update actions exposed by the flow store. */
export interface NodeSlice {
  addNode: (type: K8sResourceType, position?: { x: number; y: number }, parentId?: string) => void;
  deleteNodes: (nodesToDelete: Node[]) => void;
  updateNodeData: (nodeId: string, newData: Partial<K8sNodeData>) => void;
  onNodeClick: (event: React.MouseEvent, node: Node) => void;
  onPaneClick: () => void;
  onNodeDragStart: (event: any, node: Node) => void;
  onNodeDrag: (event: any, node: Node) => void;
  onNodeDragStop: (event: any, node: Node) => void;
  onNodeResize: (event: any, node: Node) => void;
  onNodeResizeStop: (event: any, node: Node) => void;
  copyNodes: () => void;
  pasteNodes: () => void;
  groupNodes: (nodeIds: string[]) => void;
  ungroupNodes: (nodeIds: string[]) => void;
  alignAllNodesToGrid: (gridGap?: number) => void;
}

/** Creates node CRUD and update actions. */
export const createNodeSlice: StateCreator<FlowState, [], [], NodeSlice> = (set, get) => {
  // Initialize handlers with set/get
  const actions = nodeActions(set, get);
  const drag = dragHandlers(set, get);
  const resize = resizeHandlers(set, get);
  const clipboard = clipboardHandlers(set, get);

  return {
    ...actions,
    ...drag,
    ...resize,
    ...clipboard,
  };
};
