import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildHpaManifest,
  findHpaScaleTarget,
  isStatefulSetVolumeClaimTemplate,
} from '@/features/manifest/resources';
import {
  buildPodOrDeploymentManifest,
  buildStatefulSetManifest,
} from '@/features/manifest/workloads';
import { logger } from '@/features/logging/logger';

describe('manifest resources', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns false when an edge points to a missing node', () => {
    const targetEdgeMap = new Map([['pvc-1', [{ source: 'missing', target: 'pvc-1' }]]]);

    expect(isStatefulSetVolumeClaimTemplate('pvc-1', new Map(), targetEdgeMap)).toBe(false);
  });

  it('detects a StatefulSet parent for a child node', () => {
    const parent = { id: 'sts-1', type: 'StatefulSet', data: {} };
    const child = { id: 'pod-1', type: 'Pod', parentId: 'sts-1', data: {} };
    const nodeMap = new Map([[parent.id, parent], [child.id, child]]);
    const targetEdgeMap = new Map([['pvc-1', [{ source: 'pod-1', target: 'pvc-1' }]]]);

    expect(isStatefulSetVolumeClaimTemplate('pvc-1', nodeMap, targetEdgeMap)).toBe(true);
  });

  it('finds an incoming HPA scale target without an outgoing edge', () => {
    const hpa = { id: 'hpa-1', type: 'HPA', data: {} };
    const deployment = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };
    const nodeMap = new Map([[hpa.id, hpa], [deployment.id, deployment]]);
    const targetEdgeMap = new Map([['hpa-1', [{ source: 'dep-1', target: 'hpa-1' }]]]);

    expect(findHpaScaleTarget('hpa-1', nodeMap, new Map(), targetEdgeMap)).toBe(deployment);
  });

  it('returns null when no explicit HPA target matches', () => {
    const hpa = { id: 'hpa-1', type: 'HPA', data: { targetWorkload: 'missing-target' } };
    const nodeMap = new Map([[hpa.id, hpa]]);

    expect(findHpaScaleTarget('hpa-1', nodeMap, new Map())).toBeNull();
  });

  it('warns with the node id when an HPA has no label or target', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const hpa = { id: 'hpa-no-label', type: 'HPA', data: {} };
    const nodeMap = new Map([[hpa.id, hpa]]);

    expect(buildHpaManifest(hpa, {}, nodeMap, new Map())).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('hpa-no-label'));
  });
});

describe('manifest workloads', () => {
  it('uses indexed PVC names and keeps metadata labels on StatefulSets', () => {
    const statefulSet = { id: 'sts-1', type: 'StatefulSet', data: { label: 'db', replicas: 2 } };
    const pvc = { id: 'pvc-1', type: 'PVC', data: { label: '@@@' } };
    const nodeMap = new Map([[statefulSet.id, statefulSet], [pvc.id, pvc]]);
    const sourceEdgeMap = new Map([['sts-1', [{ source: 'sts-1', target: 'pvc-1' }]]]);

    const manifest = buildStatefulSetManifest(
      statefulSet,
      { name: 'db', labels: { team: 'data' } },
      'db',
      new Map(),
      sourceEdgeMap,
      nodeMap
    );

    expect(manifest.spec.volumeClaimTemplates[0].metadata.name).toBe('data-0');
    expect(manifest.metadata.labels).toEqual({ team: 'data', app: 'db' });
    expect(manifest.spec.template.metadata.labels).toEqual({ team: 'data', app: 'db' });
  });

  it('keeps metadata labels on pod and deployment manifests', () => {
    const pod = { id: 'pod-1', type: 'Pod', data: { label: 'web', image: 'nginx' } };
    const nodeMap = new Map([[pod.id, pod]]);

    const manifest = buildPodOrDeploymentManifest(
      pod,
      { name: 'web', labels: { team: 'frontend' } },
      'web',
      new Map(),
      new Map(),
      nodeMap
    );

    expect(manifest.metadata.labels).toEqual({ team: 'frontend', app: 'web' });
  });
});
