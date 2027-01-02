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
  updatedAt?: number;
  profileName?: string;
  resourceName?: string;
  resourceType?: string;
}
