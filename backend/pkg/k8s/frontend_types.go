package k8s

// K8sResourceType defines string constants for supported Kubernetes canvas resource node types.
type K8sResourceType string

const (
	TypePod         K8sResourceType = "Pod"
	TypeService     K8sResourceType = "Service"
	TypeDeployment  K8sResourceType = "Deployment"
	TypeStatefulSet K8sResourceType = "StatefulSet"
	TypeNamespace   K8sResourceType = "Namespace"
	TypeInternet    K8sResourceType = "Internet"
	TypeIngress     K8sResourceType = "Ingress"
	TypeHPA         K8sResourceType = "HPA"
	TypeVPA         K8sResourceType = "VPA"
	TypePVC         K8sResourceType = "PVC"
	TypeConfigMap   K8sResourceType = "ConfigMap"
	TypeSecret      K8sResourceType = "Secret"
)

// ConfigDataItem represents a single key-value data pair stored inside a ConfigMap or Secret.
type ConfigDataItem struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

// ResourceLimitItem represents a resource limit configuration attached to a workload node.
type ResourceLimitItem struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	CpuRequest    string `json:"cpuRequest,omitempty"`
	CpuLimit      string `json:"cpuLimit,omitempty"`
	MemoryRequest string `json:"memoryRequest,omitempty"`
	MemoryLimit   string `json:"memoryLimit,omitempty"`
}

// HpaItem represents a HorizontalPodAutoscaler configuration attached to a workload node.
type HpaItem struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	MinReplicas  int    `json:"minReplicas"`
	MaxReplicas  int    `json:"maxReplicas"`
	TargetCPU    int    `json:"targetCPU"`
	TargetMemory *int   `json:"targetMemory,omitempty"`
}

// VpaItem represents a VerticalPodAutoscaler profile attached to a workload node.
type VpaItem struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	UpdateMode   string `json:"updateMode"`
	ProfileName  string `json:"profileName,omitempty"`
	ResourceName string `json:"resourceName,omitempty"`
	ResourceType string `json:"resourceType,omitempty"`
	UpdatedAt    int64  `json:"updatedAt,omitempty"`
}

// K8sNodeData encapsulates configuration attributes for a canvas node.
type K8sNodeData struct {
	ID              string                 `json:"id"`
	Label           string                 `json:"label"`
	Type            K8sResourceType        `json:"type"`
	WorkloadType    string                 `json:"workloadType,omitempty"`
	Replicas        *int                   `json:"replicas,omitempty"`
	Image           string                 `json:"image,omitempty"`
	ServiceType     string                 `json:"serviceType,omitempty"`
	Port            int                    `json:"port,omitempty"`
	TargetPort      int                    `json:"targetPort,omitempty"`
	NodePort        int                    `json:"nodePort,omitempty"`
	Selector        string                 `json:"selector,omitempty"`
	IngressTargets  []string               `json:"ingressTargets,omitempty"`
	Status          string                 `json:"status,omitempty"`
	Webserver       string                 `json:"webserver,omitempty"`
	Runtime         string                 `json:"runtime,omitempty"`
	Framework       string                 `json:"framework,omitempty"`
	RestartPolicy   string                 `json:"restartPolicy,omitempty"`
	CpuRequest      string                 `json:"cpuRequest,omitempty"`
	CpuLimit        string                 `json:"cpuLimit,omitempty"`
	MemoryRequest   string                 `json:"memoryRequest,omitempty"`
	MemoryLimit     string                 `json:"memoryLimit,omitempty"`
	MinReplicas     *int                   `json:"minReplicas,omitempty"`
	MaxReplicas     *int                   `json:"maxReplicas,omitempty"`
	TargetCPU       *int                   `json:"targetCPU,omitempty"`
	TargetMemory    *int                   `json:"targetMemory,omitempty"`
	UpdateMode      string                 `json:"updateMode,omitempty"`
	IngressHost        string                 `json:"ingressHost,omitempty"`
	IngressPath        string                 `json:"ingressPath,omitempty"`
	BackendServiceName string                 `json:"backendServiceName,omitempty"`
	ServicePort        int                    `json:"servicePort,omitempty"`
	Traffic         float64                `json:"traffic,omitempty"`
	YamlSettings    map[string]bool        `json:"yamlSettings,omitempty"`
	StorageCapacity string                 `json:"storageCapacity,omitempty"`
	AccessMode      string                 `json:"accessMode,omitempty"`
	StorageClass    string                 `json:"storageClass,omitempty"`
	ConfigData      []ConfigDataItem       `json:"configData,omitempty"`
	ResourceLimits  []ResourceLimitItem    `json:"resourceLimits,omitempty"`
	Hpas            []HpaItem              `json:"hpas,omitempty"`
	Vpas            []VpaItem              `json:"vpas,omitempty"`
}

// FrontendNode represents a node object received from the frontend canvas payload.
type FrontendNode struct {
	ID       string      `json:"id"`
	Type     string      `json:"type"`
	Data     K8sNodeData `json:"data"`
	ParentID string      `json:"parentId,omitempty"`
}

// FrontendEdge represents a connection edge object received from the frontend canvas payload.
type FrontendEdge struct {
	ID     string `json:"id"`
	Source string `json:"source"`
	Target string `json:"target"`
}
