import type { K8sResourceType, IngressPathRule, PodLayoutMode } from './resources';
import type {
  K8sRoleRule,
  K8sRoleBindingItem,
  K8sRoleItem,
} from './iam';
import type { TrafficWeightProfile } from './traffic';
import type {
  K8sConfigMapItem,
  K8sSecretItem,
  K8sHpaItem,
  K8sVpaItem,
  K8sResourceLimitItem,
  ResourceLimitOverrides,
} from './libraryItems';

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
  dropFeedback?: 'valid' | 'invalid';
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
  /** VPA simulation output: latest recommendation and applied runtime request override. */
  vpaRecommendedCpu?: string;
  vpaRecommendedMemory?: string;
  vpaAppliedCpuRequest?: string;
  vpaAppliedMemoryRequest?: string;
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
  /** Optional weight/mix profile controlling how heavy Internet traffic is delivered to workloads. */
  trafficWeightProfile?: TrafficWeightProfile;
  /** Name of the combined profile last applied to this Internet node, if still active. */
  activeCombinedProfileName?: string;
  /** Weight selected for the current simulation tick. */
  currentTrafficWeight?: number;
  /** Effective Internet traffic after applying the selected weight for the current tick. */
  currentWeightedTraffic?: number;
  parentReplicas?: number;
  displaySettings?: Record<string, boolean>;
  yamlSettings?: Record<string, boolean>;

  // PVC specific fields
  storageCapacity?: string;
  accessMode?: 'ReadWriteOnce' | 'ReadWriteOncePod' | 'ReadOnlyMany' | 'ReadWriteMany';
  storageClass?: string;
  pvcStatus?: 'Pending' | 'Bound' | 'Multi-Attach Error';

  // ConfigMap & Secret specific fields
  configData?: Array<{ key: string; value: string }>;

  // Role, ConfigMap, Secret, HPA & ResourceLimit specific attached fields
  roleKind?: 'Role' | 'ClusterRole';
  rules?: K8sRoleRule[];
  roles?: K8sRoleItem[];
  roleBindings?: K8sRoleBindingItem[];
  configMaps?: K8sConfigMapItem[];
  secrets?: K8sSecretItem[];
  hpas?: K8sHpaItem[];
  vpas?: K8sVpaItem[];
  resourceLimits?: K8sResourceLimitItem[];
}
