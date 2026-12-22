import { IngressPathRule } from '@/types';
import { safeRandom } from '@/lib/utils';

export const createRowId = (): string => safeRandom().toString(36).slice(2, 9);

export const createInitialRows = (
  selectedNode: any,
  serviceNames: string[],
  getServicePort: (name: string) => number
): IngressPathRule[] => {
  const existing = selectedNode?.data?.ingressPaths;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const primaryService = selectedNode?.data?.backendServiceName || serviceNames[0] || '';
  return [
    {
      id: createRowId(),
      path: selectedNode?.data?.ingressPath || '/',
      pathType: 'Prefix',
      serviceName: primaryService,
      servicePort: Number(selectedNode?.data?.servicePort || getServicePort(primaryService)),
    },
  ];
};
