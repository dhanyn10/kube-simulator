import { describe, it, expect } from 'vitest';
import {
  collectIncomingEdges,
  collectWorkloadSelectorLabels,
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

  it('handles controller parent type, label, and id fallbacks', () => {
    // Parent exists but is not a controller -> fall through to the workload label.
    const namespaceParent = node('ns-parent', 'Namespace', {});
    const podInNamespace = node('pod-ns', 'Pod', { label: 'web' }, { parentId: 'ns-parent' });
    expect(resolveWorkloadSelectorLabel(podInNamespace, buildMap(namespaceParent, podInNamespace))).toBe('web');

    // Parent without a type -> fallback to '' and is not a controller.
    const untypedParent = { id: 'untyped-parent' };
    const podWithUntypedParent = node('pod-untyped', 'Pod', { label: 'api' }, { parentId: 'untyped-parent' });
    expect(
      resolveWorkloadSelectorLabel(podWithUntypedParent, buildMap(untypedParent, podWithUntypedParent))
    ).toBe('api');

    // Controller label sanitizes to empty -> fallback to the parent id (manifest name fallback).
    const emptyLabelParent = node('dep-empty', 'Deployment', { label: '---' });
    const podWithEmptyParentLabel = node('pod-empty', 'Pod', {}, { parentId: 'dep-empty' });
    expect(
      resolveWorkloadSelectorLabel(podWithEmptyParentLabel, buildMap(emptyLabelParent, podWithEmptyParentLabel))
    ).toBe('dep-empty');

    // Controller without a label -> fallback to the parent id.
    const idOnlyParent = node('dep-id-only', 'Deployment', {});
    const podWithIdOnlyParent = node('pod-id-only', 'Pod', {}, { parentId: 'dep-id-only' });
    expect(
      resolveWorkloadSelectorLabel(podWithIdOnlyParent, buildMap(idOnlyParent, podWithIdOnlyParent))
    ).toBe('dep-id-only');
  });

  it('handles workload type and label fallbacks', () => {
    // Node without a type -> type fallback to '' outside WORKLOAD_TYPES.
    const untypedWorkload = { id: 'untyped-workload', data: { label: 'web' } };
    expect(resolveWorkloadSelectorLabel(untypedWorkload as any, buildMap(untypedWorkload as any))).toBeNull();

    // Workload label sanitizes to empty -> fallback to the node id (manifest name fallback).
    const emptyLabelWorkload = node('dep-empty-label', 'Deployment', { label: '---' });
    expect(resolveWorkloadSelectorLabel(emptyLabelWorkload, buildMap(emptyLabelWorkload))).toBe('dep-empty-label');
  });

  it('collects controller labels from data-only parent ids and skips non-controller parents', () => {
    // Non-Pod workload -> the parent lookup is skipped entirely.
    const deployment = node('dep', 'Deployment', {
      label: 'web',
      baseName: 'web-base',
      labels: { app: 'web-app' },
    });
    expect([...collectWorkloadSelectorLabels(deployment, buildMap(deployment))].sort()).toEqual([
      'web',
      'web-app',
      'web-base',
    ]);

    // Pod with only data.parentId pointing at an untyped parent -> type fallback
    // and the parent is not a controller.
    const untypedParent = { id: 'untyped-parent', data: {} };
    const pod = node('pod', 'Pod', { label: 'api', parentId: 'untyped-parent' });
    expect([...collectWorkloadSelectorLabels(pod, buildMap(untypedParent, pod))]).toEqual(['api']);
  });

  it('falls back to the service id when nothing else resolves the selector', () => {
    const service = { id: 'svc-fallback', type: 'Service', data: {} };
    expect(resolveEffectiveServiceSelector(service as any, buildMap(service as any), [])).toBe('svc-fallback');
  });

  it('returns null for missing nodes, non-Service pairs, untyped workloads, and unresolved labels', () => {
    const service = node('svc2', 'Service', {});
    const untypedTarget = { id: 'untyped-target', data: {} };
    const unlabeledPod = node('pod-no-label', 'Pod', {});
    const ingress = node('ing2', 'Ingress', {});
    const pvc = node('pvc2', 'PVC', {});
    const nodeMap = buildMap(service, untypedTarget, unlabeledPod, ingress, pvc);

    // Edge references a node that does not exist.
    expect(resolveServiceWorkloadAttachment({ source: 'svc2', target: 'ghost' }, nodeMap)).toBeNull();

    // Neither side of the edge is a Service.
    expect(resolveServiceWorkloadAttachment({ source: 'ing2', target: 'pvc2' }, nodeMap)).toBeNull();

    // Workload node has no type -> type fallback and not a workload type.
    expect(resolveServiceWorkloadAttachment({ source: 'svc2', target: 'untyped-target' }, nodeMap)).toBeNull();

    // Workload type is known but its selector label cannot be resolved.
    expect(resolveServiceWorkloadAttachment({ source: 'svc2', target: 'pod-no-label' }, nodeMap)).toBeNull();
  });

  it('keeps unrelated edges and edges to workload nodes without a type', () => {
    const service = node('svc3', 'Service', {});
    const web = node('web3', 'Pod', { label: 'web-app' });
    const untyped = { id: 'untyped-node', data: {} };
    const nodeMap = buildMap(service, web, untyped);

    const edges = [
      { id: 'e-web', source: 'web3', target: 'svc3' },
      { id: 'e-unrelated', source: 'web3', target: 'untyped-node' },
      { id: 'e-untyped', source: 'svc3', target: 'untyped-node' },
    ];

    expect(
      pruneConflictingServiceWorkloadEdges('svc3', 'web-app', nodeMap, edges).map((edge) => edge.id)
    ).toEqual(['e-web', 'e-unrelated', 'e-untyped']);
  });

  it('returns no incoming edges without a map and filters edges by target', () => {
    expect(collectIncomingEdges('node-a')).toEqual([]);

    const edgeMap = new Map([
      [
        'source-a',
        [
          { id: 'e-match', source: 'source-a', target: 'node-a' },
          { id: 'e-other', source: 'source-a', target: 'node-b' },
        ],
      ],
    ]);

    expect(collectIncomingEdges('node-a', edgeMap).map((edge) => edge.id)).toEqual(['e-match']);
  });
});
