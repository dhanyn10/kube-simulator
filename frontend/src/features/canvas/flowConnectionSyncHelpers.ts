export type { ConnectedNodeSyncContext } from './flowConnectionNodeSync';
export {
  isValidServiceSelectorTarget,
  buildConnectedServiceIngressData,
  buildConnectedServiceWorkloadData,
  buildConnectedServiceData,
  shouldApplyTargetServiceSelector,
  syncConnectedPvcNode,
  syncConnectedSourceNode,
  syncConnectedTargetNode,
  updateConnectedNodeState,
} from './flowConnectionNodeSync';

export {
  getConnectedPvcEndpoint,
  collectExistingPvcWorkloads,
  checkPvcTopologyError,
} from './flowConnectionPvcSync';

export {
  resolveConnectionHandles,
  applyConnectedNodesSync,
} from './flowConnectionEdgeSync';
