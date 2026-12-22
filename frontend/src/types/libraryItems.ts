export interface K8sConfigMapItem {
  id: string;
  name: string;
  configData: Array<{ key: string; value: string }>;
  profileName?: string;
  resourceName?: string;
  resourceType?: string;
}

export interface K8sSecretItem {
  id: string;
  name: string;
  secretData: Array<{ key: string; value: string }>;
  type?: string;
  profileName?: string;
  resourceName?: string;
  resourceType?: string;
}

export interface K8sHpaItem {
  id: string;
  name: string;
  minReplicas: number;
  maxReplicas: number;
  targetCPU: number;
  targetMemory?: number;
  /** Canvas/profile where the reusable HPA profile was created, for overview tables. */
  profileName?: string;
  /** Target element label recorded when the profile was saved from a node. */
  resourceName?: string;
  /** Target element type recorded when the profile was saved from a node. */
  resourceType?: string;
  /** Last modification time for reusable library items. */
  updatedAt?: number;
}

/** Vertical Pod Autoscaler update behaviour (autoscaling.k8s.io/v1). */
export type VpaUpdateMode = 'Off' | 'Initial' | 'Recreate' | 'Auto';

export interface K8sVpaItem {
  id: string;
  name: string;
  /** How the VPA applies its recommendations. Defaults to `Off` (recommendation only). */
  updateMode: VpaUpdateMode;
  /** Canvas/profile where the reusable VPA profile was created, for overview tables. */
  profileName?: string;
  /** Target element label recorded when the profile was saved from a node. */
  resourceName?: string;
  /** Target element type recorded when the profile was saved from a node. */
  resourceType?: string;
  /** Last modification time for reusable library items. */
  updatedAt?: number;
}

export interface K8sResourceLimitItem {
  id: string;
  name: string;
  cpuRequest?: string;
  cpuLimit?: string;
  memoryRequest?: string;
  memoryLimit?: string;
  /** Legacy field names accepted from older saved projects. */
  requestCpu?: string;
  limitCpu?: string;
  requestMemory?: string;
  limitMemory?: string;
  /** Last modification time for reusable library items. */
  updatedAt?: number;
  /** Canvas/profile where the reusable item was created, for overview tables. */
  profileName?: string;
  /** Target element label recorded when the item was saved from a node. */
  resourceName?: string;
  /** Target element type recorded when the item was saved from a node. */
  resourceType?: string;
}

/** Per-node overrides applied on top of a reusable resource limit item. */
export type ResourceLimitOverrides = Partial<Pick<
  K8sResourceLimitItem,
  'cpuRequest' | 'cpuLimit' | 'memoryRequest' | 'memoryLimit'
>>;
