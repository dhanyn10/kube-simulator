import {
  Box,
  Layers,
  Network,
  Folder,
  Globe,
  Database,
  HardDrive,
  Settings,
  Lock,
  ShieldCheck,
  UserCheck,
  Cpu,
  Route,
  Gauge,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ArrowsFromAxisHorizontalIcon, ArrowsFromAxisVerticalIcon } from '@/features/ui/icons/ArrowsFromAxisIcons';
import { K8sResourceType } from '@/types';

export interface SidebarItem {
  type: K8sResourceType;
  icon: LucideIcon;
  label: string;
  desc: string;
}

export const SIDEBAR_ITEMS: SidebarItem[] = [
  { type: 'IAM', icon: UserCheck, label: 'Kube IAM', desc: 'IAM User Management' },
  { type: 'Worker', icon: Cpu, label: 'Worker Nodes', desc: 'Hardware & Scaling' },
  { type: 'Pod', icon: Box, label: 'Pod', desc: 'Atomic unit of K8s' },
  { type: 'Service', icon: Network, label: 'Service', desc: 'Network endpoint' },
  { type: 'Deployment', icon: Layers, label: 'Deployment', desc: 'Pod controller' },
  { type: 'StatefulSet', icon: Database, label: 'StatefulSet', desc: 'Stateful Pod Controller' },
  { type: 'Namespace', icon: Folder, label: 'Namespace', desc: 'Virtual cluster' },
  { type: 'Internet', icon: Globe, label: 'Internet', desc: 'External Component' },
  { type: 'Ingress', icon: Route, label: 'Ingress', desc: 'External Access' },
  { type: 'HPA', icon: ArrowsFromAxisHorizontalIcon, label: 'HPA', desc: 'Auto-scaling' },
  { type: 'VPA', icon: ArrowsFromAxisVerticalIcon, label: 'VPA', desc: 'Vertical auto-scaling' },
  { type: 'ResourceLimit', icon: Gauge, label: 'Resource Limit', desc: 'Limits & Requests' },
  { type: 'PVC', icon: HardDrive, label: 'PVC', desc: 'Storage Claim' },
  { type: 'Role', icon: ShieldCheck, label: 'Role', desc: 'RBAC Access Role' },
  { type: 'ConfigMap', icon: Settings, label: 'ConfigMap', desc: 'General Config' },
  { type: 'Secret', icon: Lock, label: 'Secret', desc: 'Sensitive Data' },
];

export const DETACHED_MODAL_REQUESTS: Partial<Record<K8sResourceType, string>> = {
  IAM: 'KUBE_IAM',
  Worker: 'WORKER_BUDGET',
  ConfigMap: 'CONFIG_MAP_LIST',
  Secret: 'SECRET_LIST',
  HPA: 'HPA_LIST',
  VPA: 'VPA_LIST',
  ResourceLimit: 'RESOURCE_LIMIT_LIST',
  Role: 'ROLE_LIST',
};
