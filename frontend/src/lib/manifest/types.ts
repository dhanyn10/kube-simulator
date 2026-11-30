/** Shared Kubernetes manifest types and graph map aliases for the manifest modules. */

import type { Pod, Service, ConfigMap, Secret, PersistentVolumeClaim, Namespace } from 'kubernetes-types/core/v1';
import type { Deployment, StatefulSet, ReplicaSet } from 'kubernetes-types/apps/v1';
import type { Ingress } from 'kubernetes-types/networking/v1';
import type { HorizontalPodAutoscaler } from 'kubernetes-types/autoscaling/v2';
import type { Role, ClusterRole, RoleBinding, ClusterRoleBinding } from 'kubernetes-types/rbac/v1';

/** Union of Kubernetes resource types emitted by the manifest generator. */
export type K8sManifest =
  | Pod | Service | ConfigMap | Secret | PersistentVolumeClaim | Namespace
  | Deployment | StatefulSet | ReplicaSet | Ingress | HorizontalPodAutoscaler
  | Role | ClusterRole | RoleBinding | ClusterRoleBinding;

/** Map of canvas node ids to node objects. */
export type NodeMap = Map<string, any>;
/** Map of canvas edge endpoint ids to their incident edges. */
export type EdgeMap = Map<string, any[]>;
