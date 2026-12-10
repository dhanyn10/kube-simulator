/** Shared Kubernetes manifest types and graph map aliases for the manifest modules. */

import type { Pod, Service, ConfigMap, Secret, PersistentVolumeClaim, Namespace } from 'kubernetes-types/core/v1';
import type { Deployment, StatefulSet, ReplicaSet } from 'kubernetes-types/apps/v1';
import type { Ingress } from 'kubernetes-types/networking/v1';
import type { HorizontalPodAutoscaler } from 'kubernetes-types/autoscaling/v2';
import type { Role, ClusterRole, RoleBinding, ClusterRoleBinding } from 'kubernetes-types/rbac/v1';

/**
 * VerticalPodAutoscaler shape (autoscaling.k8s.io/v1). This is a CRD add-on,
 * so it is not part of the built-in `kubernetes-types` package and is declared
 * locally for the subset of fields this simulator emits.
 */
export interface VerticalPodAutoscaler {
  apiVersion: 'autoscaling.k8s.io/v1';
  kind: 'VerticalPodAutoscaler';
  metadata: { name: string; namespace?: string };
  spec: {
    targetRef: { apiVersion: string; kind: string; name: string };
    updatePolicy?: { updateMode?: 'Off' | 'Initial' | 'Recreate' | 'Auto' };
  };
}

/** Union of Kubernetes resource types emitted by the manifest generator. */
export type K8sManifest =
  | Pod | Service | ConfigMap | Secret | PersistentVolumeClaim | Namespace
  | Deployment | StatefulSet | ReplicaSet | Ingress | HorizontalPodAutoscaler
  | VerticalPodAutoscaler
  | Role | ClusterRole | RoleBinding | ClusterRoleBinding;

/** Map of canvas node ids to node objects. */
export type NodeMap = Map<string, any>;
/** Map of canvas edge endpoint ids to their incident edges. */
export type EdgeMap = Map<string, any[]>;
