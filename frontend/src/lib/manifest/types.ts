import type { Pod, Service, ConfigMap, Secret, PersistentVolumeClaim, Namespace } from 'kubernetes-types/core/v1';
import type { Deployment, StatefulSet, ReplicaSet } from 'kubernetes-types/apps/v1';
import type { Ingress } from 'kubernetes-types/networking/v1';
import type { HorizontalPodAutoscaler } from 'kubernetes-types/autoscaling/v2';
import type { Role, ClusterRole, RoleBinding, ClusterRoleBinding } from 'kubernetes-types/rbac/v1';

export type K8sManifest =
  | Pod | Service | ConfigMap | Secret | PersistentVolumeClaim | Namespace
  | Deployment | StatefulSet | ReplicaSet | Ingress | HorizontalPodAutoscaler
  | Role | ClusterRole | RoleBinding | ClusterRoleBinding;

export type NodeMap = Map<string, any>;
export type EdgeMap = Map<string, any[]>;
