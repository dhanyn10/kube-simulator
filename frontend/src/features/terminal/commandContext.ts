import { Node } from '@xyflow/react';
import { K8sNodeData } from '@/types';

export interface CommandContext {
  cmd: string;
  cmdLower: string;
  nodes: Node[];
  isSimulating: boolean;
  updateNodeData: (id: string, data: any) => void;
  addActivityLog: (line: string) => void;
  deleteNodes: (nodes: Node[]) => void;
  getStoreState: () => any;
  setStoreState: (state: any) => void;
  overridePrevReplicas?: number;
  overridePrevImage?: string;
  /** True when the command mirrors a canvas/UI change the store already applied. */
  liveSync?: boolean;
}

export const getNodeData = (node: Node): K8sNodeData => (node.data ?? {}) as K8sNodeData;
