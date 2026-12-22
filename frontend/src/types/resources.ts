export type K8sResourceType = 'Pod' | 'Service' | 'Deployment' | 'StatefulSet' | 'Namespace' | 'Internet' | 'Ingress' | 'HPA' | 'VPA' | 'ResourceLimit' | 'PVC' | 'ConfigMap' | 'Secret' | 'Role' | 'IAM' | 'Worker';

export interface IngressPathRule {
  id: string;
  path: string;
  serviceName?: string;
  pathType?: 'Prefix' | 'Exact';
  servicePort?: number;
}

/** Canvas layout mode for Pod cards hosted by a workload. */
export type PodLayoutMode = 'vertical' | 'grid';
