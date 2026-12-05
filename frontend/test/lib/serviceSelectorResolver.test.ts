import { describe, it, expect } from 'vitest';
import {
  pruneConflictingServiceWorkloadEdges,
  resolveEffectiveServiceSelector,
  resolveServiceWorkloadAttachment,
  resolveWorkloadSelectorLabel,
  workloadMatchesServiceSelector,
} from '@/lib/serviceSelectorResolver';

const node = (id: string, type: string, data: Record<string, any> = {}, extra: Record<string, any> = {}) => ({
  id,
  type,
  data,
  ...extra,
});

const buildMap = (...nodes: any[]) => new Map(nodes.map((item) => [item.id, item]));

describe('serviceSelectorResolver', () => {
  it('prefers a connected workload label over an explicit selector', () => {
    const service = node('svc', 'Service', { selector: 'legacy-label' });
    const pod = node('pod', 'Pod', { label: 'web-app' });
    const nodeMap = buildMap(service, pod);

    const selector = resolveEffectiveServiceSelector(
      service,
      nodeMap,
      [{ id: 'e1', source: 'svc', target: 'pod' }]
    );

    expect(selector).toBe('web-app');
  });

  it('falls back to the explicit selector when no workload is connected', () => {
    const service = node('svc', 'Service', { selector: 'legacy-label' });
    const nodeMap = buildMap(service);

    expect(resolveEffectiveServiceSelector(service, nodeMap, [])).toBe('legacy-label');
  });

  it('resolves a child Pod to its controller label', () => {
    const deployment = node('dep', 'Deployment', { label: 'frontend-web' });
    const pod = node('pod', 'Pod', { label: 'frontend-web-0' }, { parentId: 'dep' });
    const nodeMap = buildMap(deployment, pod);

    expect(resolveWorkloadSelectorLabel(pod, nodeMap)).toBe('frontend-web');
    expect(workloadMatchesServiceSelector(pod, nodeMap, 'frontend-web')).toBe(true);
  });

  it('detects Service/workload attachments in both edge directions', () => {
    const service = node('svc', 'Service', {});
    const pod = node('pod', 'Pod', { label: 'web-app' });
    const ingress = node('ing', 'Ingress', { label: 'main-ingress' });
    const nodeMap = buildMap(service, pod, ingress);

    expect(
      resolveServiceWorkloadAttachment({ source: 'svc', target: 'pod' }, nodeMap)
    ).toMatchObject({ serviceId: 'svc', workloadId: 'pod', label: 'web-app' });

    expect(
      resolveServiceWorkloadAttachment({ source: 'pod', target: 'svc' }, nodeMap)
    ).toMatchObject({ serviceId: 'svc', workloadId: 'pod', label: 'web-app' });

    expect(
      resolveServiceWorkloadAttachment({ source: 'svc', target: 'ing' }, nodeMap)
    ).toBeNull();
  });

  it('prunes Service edges that point at a different app label', () => {
    const service = node('svc', 'Service', {});
    const web = node('web', 'Pod', { label: 'web-app' });
    const api = node('api', 'Deployment', { label: 'api-app' });
    const ingress = node('ing', 'Ingress', { label: 'main-ingress' });
    const nodeMap = buildMap(service, web, api, ingress);

    const edges = [
      { id: 'e1', source: 'svc', target: 'web' },
      { id: 'e2', source: 'api', target: 'svc' },
      { id: 'e3', source: 'svc', target: 'ing' },
      { id: 'e4', source: 'web', target: 'svc' },
    ];

    const pruned = pruneConflictingServiceWorkloadEdges('svc', 'web-app', nodeMap, edges);

    expect(pruned.map((edge) => edge.id)).toEqual(['e1', 'e3', 'e4']);
  });
});
