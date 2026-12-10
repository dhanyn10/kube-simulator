export type K8sResourceType = 'Pod' | 'Service' | 'Deployment' | 'StatefulSet' | 'Namespace' | 'Internet' | 'Ingress' | 'HPA' | 'VPA' | 'ResourceLimit' | 'PVC' | 'ConfigMap' | 'Secret' | 'Role' | 'IAM' | 'Worker';

export interface IngressPathRule {
  id: string;
  path: string;
  serviceName?: string;
  pathType?: 'Prefix' | 'Exact';
  servicePort?: number;
}

export interface KubeIAMPolicy {
  name: string;
  type: 'Default' | 'Custom';
  description: string;
}

export interface KubeIAMUser {
  id: string;
  username: string;
  accessType: 'Full Access' | 'Managed Access';
  policies: KubeIAMPolicy[];
  createdAt: number;
}

export interface K8sDigitalCertificate {
  user: string;
  subject: string;
  issuer: string;
  serialNumber: string;
  validFrom: string;
  validTo: string;
  authType: 'X.509 Certificate' | 'ServiceAccount Token' | 'Bearer Token';
  tokenSignature: string;
  fingerprint: string;
  status: 'VERIFIED & VALID' | 'REVOKED' | 'EXPIRED';
}

export interface K8sRoleRule {
  apiGroups: string[];
  resources: string[];
  verbs: string[];
}

export interface K8sRoleSubject {
  kind: 'User' | 'ServiceAccount' | 'Group';
  name: string;
  namespace?: string;
}

export interface K8sRoleBindingItem {
  id: string;
  name: string;
  roleRef: string; // References K8sRoleItem name or id
  subjects: Array<string | K8sRoleSubject>;
  namespace?: string;
  createdAt?: number;
}

export interface K8sRoleItem {
  id: string;
  name: string;
  roleKind?: 'Role' | 'ClusterRole';
  rules: K8sRoleRule[];
  assignedUsers?: string[];
  subjects?: K8sRoleSubject[];
  createdAt?: number;
}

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

/** Canvas layout mode for Pod cards hosted by a workload. */
export type PodLayoutMode = 'vertical' | 'grid';

export interface K8sNodeData {
  [key: string]: any;
  label: string;
  type: K8sResourceType;
  workloadType?: 'Deployment' | 'StatefulSet' | 'ReplicaSet';
  /** Per-workload canvas presentation of its child Pod cards. Defaults to `vertical`. */
  podLayoutMode?: PodLayoutMode;
  replicas?: number;
  image?: string;
  serviceType?: 'ClusterIP' | 'NodePort' | 'LoadBalancer' | 'Headless';
  externalTrafficPolicy?: 'Cluster' | 'Local';
  entryNode?: string;
  assignedNode?: string;
  port?: number;
  targetPort?: number;
  nodePort?: number;
  selector?: string;
  ingressTargets?: string[];
  onDelete?: () => void;
  onRename?: (newName: string) => void;
  isHovered?: boolean;
  isDetaching?: boolean;
  width?: number;
  height?: number;
  
  // Application Stack fields
  status?: 'pending' | 'ready' | 'crashing';
  webserver?: string;
  runtime?: string;
  framework?: string;
  restartPolicy?: 'Always' | 'OnFailure' | 'Never';
  isAutoNamed?: boolean;
  baseName?: string;

  // Resource Limits
  cpuRequest?: string;
  cpuLimit?: string;
  memoryRequest?: string;
  memoryLimit?: string;
  /** Reference to a reusable resource limit library item. */
  resourceLimitItemId?: string;
  /** Values overridden for this node without changing the shared library item. */
  resourceLimitOverrides?: ResourceLimitOverrides;

  // HPA specific fields
  minReplicas?: number;
  maxReplicas?: number;
  targetCPU?: number;
  targetMemory?: number;

  // Simulation runtime fields — written while running, cleared on stop.
  /** Current CPU percentage observed by a connected HPA. */
  currentCPU?: number;
  /** Consecutive low-CPU ticks used by scale-down stabilization. */
  lowCpuTicks?: number;
  /** VPA recommendation-only output (written while simulating; never applied to pods). */
  vpaRecommendedCpu?: string;
  vpaRecommendedMemory?: string;
  vpaSampleCount?: number;

  // Ingress specific fields
  ingressHost?: string;
  ingressPath?: string;
  ingressClassName?: string;
  ingressEnvironment?: 'local' | 'cloud';
  ingressTlsSecretName?: string;
  backendServiceName?: string;
  pathType?: 'Prefix' | 'Exact';
  servicePort?: number;
  ingressPaths?: IngressPathRule[];

  // Internet specific fields
  traffic?: number;
  parentReplicas?: number;
  displaySettings?: Record<string, boolean>;
  yamlSettings?: Record<string, boolean>;

  // PVC specific fields
  storageCapacity?: string;
  accessMode?: 'ReadWriteOnce' | 'ReadOnlyMany' | 'ReadWriteMany';
  storageClass?: string;
  pvcStatus?: 'Pending' | 'Bound' | 'Multi-Attach Error';

  // ConfigMap & Secret specific fields
  configData?: Array<{ key: string; value: string }>;

  // Role, ConfigMap, Secret, HPA & ResourceLimit specific attached fields
  rules?: K8sRoleRule[];
  roles?: K8sRoleItem[];
  roleBindings?: K8sRoleBindingItem[];
  configMaps?: K8sConfigMapItem[];
  secrets?: K8sSecretItem[];
  hpas?: K8sHpaItem[];
  vpas?: K8sVpaItem[];
  resourceLimits?: K8sResourceLimitItem[];
}

export interface K8sManifest {
  apiVersion: string;
  kind: string;
  metadata: {
    name: string;
    labels?: Record<string, string>;
  };
  spec?: any;
}

export interface Project {
  id: number;
  name: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface HistoryLog {
  index: number;
  actionName: string;
  timestamp: number;
}

/** Outcome recorded for an executed Kube Console command. */
export type TerminalCommandStatus = 'success' | 'failure';

/** A single Kube Console command entry shown by the `history` command. */
export interface CommandHistoryEntry {
  /** Unique identifier for the command history entry. */
  id: string;
  /** Displayed command string (passwords are masked). */
  command: string;
  /** ISO-formatted timestamp indicating when the command was executed. */
  timestamp: string;
  /** Outcome captured immediately after the command ran, when available. */
  status?: TerminalCommandStatus;
}

export interface SimulationMetricPoint {
  cpuPercent: number;
  memoryPercent: number;
  cpuValue: number;
  memoryValue: number;
  /** Effective CPU request, fallback to the limit when missing. Utilization is measured against it. */
  cpuRequest?: number;
  /** Effective memory request, fallback to the limit when missing. Utilization is measured against it. */
  memoryRequest?: number;
  cpuLimit: number;
  memoryLimit: number;
  isThrottled: boolean;
  isOOM: boolean;
  trafficRpm?: number;
  latencyMs?: number;
  replicas?: number;
  minuteIndex?: number;
  tickIndex?: number;
  timestamp?: number;
}
