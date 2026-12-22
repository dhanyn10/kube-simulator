import {
  getDuplicateIngressPaths,
  getIngressPathRowErrors,
  getIngressPortError,
  resolveIngressClusterIpServices,
} from './ingressPaths';
import { ValidationSummary } from '@/features/ui/ValidationSummary';
import { isValidRfc1123Host } from '@/lib/utils';
import type { IngressLocalAccess } from './localAccess';
import { useIngressState } from './IngressSectionShared';

const collectDuplicateIssues = (data: any): string[] => {
  if (!Array.isArray(data.ingressPaths)) return [];
  return Array.from(getDuplicateIngressPaths(data.ingressPaths)).map(
    (path) => `Duplicate path: ${path}`
  );
};

const collectPathRuleIssues = (data: any, availableServiceNames: string[]): string[] => {
  const issues: string[] = [];
  if (Array.isArray(data.ingressPaths)) {
    data.ingressPaths.forEach((rule: any) => {
      const errors = getIngressPathRowErrors(rule, availableServiceNames);
      const label = rule.path || '/';
      if (errors.path) issues.push(`${label}: ${errors.path}`);
      if (errors.port) issues.push(`${label}: ${errors.port}`);
      if (errors.service) issues.push(`${label}: ${errors.service}`);
    });
    return issues;
  }
  if (data.backendServiceName && !availableServiceNames.includes(data.backendServiceName)) {
    issues.push('Backend: service is not available in this namespace.');
  }
  if (data.servicePort !== undefined && getIngressPortError(data.servicePort)) {
    issues.push(`Backend: ${getIngressPortError(data.servicePort)}`);
  }
  return issues;
};

const collectEnvironmentIssues = (
  data: any,
  isCloud: boolean,
  access: IngressLocalAccess
): string[] => {
  const issues: string[] = [];
  if (!isValidRfc1123Host(access.host)) {
    issues.push('Host must be a valid RFC 1123 domain.');
  }
  if (isCloud && !access.usesTls) {
    const hasTlsSecret = Boolean(String(data.ingressTlsSecretName || '').trim());
    issues.push(
      hasTlsSecret
        ? 'Cloud mode excludes TLS from YAML; HTTPS is disabled.'
        : 'Cloud mode has no TLS Secret; HTTPS is disabled.'
    );
  }
  if (!isCloud && !access.hasController) {
    issues.push('Local access needs a connected NodePort or LoadBalancer Service.');
  }
  return issues;
};

/** Compact pre-deploy checklist shown at the bottom of Ingress Settings. */
export const IngressValidationSummary = ({ selectedNode }: { readonly selectedNode: any }) => {
  const { data, isCloud, localAccess, nodes } = useIngressState(selectedNode);
  const { availableServiceNames } = resolveIngressClusterIpServices(selectedNode, nodes);
  const issues = [
    ...collectDuplicateIssues(data),
    ...collectPathRuleIssues(data, availableServiceNames),
    ...collectEnvironmentIssues(data, isCloud, localAccess),
  ];

  return (
    <ValidationSummary
      testId="ingress-validation-summary"
      resourceLabel="Ingress"
      issueKeyPrefix="ingress-issue"
      issues={issues}
    />
  );
};
