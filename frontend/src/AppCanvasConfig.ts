import { BackgroundVariant } from '@xyflow/react';
import {
  PodNode,
  ServiceNode,
  DeploymentNode,
  ConfigMapNode,
  SecretNode,
  InternetNode,
  NamespaceNode,
  IngressNode,
  HPANode,
  VPANode,
  ResourceLimitNode,
  PVCNode,
  ReplicaSetNode,
  RoleNode,
} from '@/features/nodes';
import { CustomEdge } from '@/features/edges';

export const nodeTypes = {
  Pod: PodNode,
  Service: ServiceNode,
  Deployment: DeploymentNode,
  StatefulSet: DeploymentNode,
  Internet: InternetNode,
  Namespace: NamespaceNode,
  Ingress: IngressNode,
  HPA: HPANode,
  VPA: VPANode,
  ResourceLimit: ResourceLimitNode,
  PVC: PVCNode,
  ConfigMap: ConfigMapNode,
  Secret: SecretNode,
  ReplicaSet: ReplicaSetNode,
  Role: RoleNode,
};

export const edgeTypes = {
  custom: CustomEdge,
};

export const defaultEdgeOptions = {
  type: 'custom',
  interactionWidth: 20,
  reconnectable: 'target' as const,
};

export const getCanvasBackgroundVariant = (variant: string): BackgroundVariant => {
  if (variant === 'lines') return BackgroundVariant.Lines;
  if (variant === 'cross') return BackgroundVariant.Cross;
  return BackgroundVariant.Dots;
};

export const getCanvasBackgroundSize = (variant: string): number => {
  if (variant === 'lines') return 1.5;
  if (variant === 'cross') return 6;
  return 2;
};
