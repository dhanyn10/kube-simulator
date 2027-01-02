import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildHpaManifest,
  buildSecretManifest,
  buildVpaManifest,
  findHpaScaleTarget,
  isStatefulSetVolumeClaimTemplate,
} from '@/features/manifest/resources';
import {
  buildPodOrDeploymentManifest,
  buildStatefulSetManifest,
} from '@/features/manifest/workloads';
import { logger } from '@/features/logging/logger';
import { getNamespace } from '@/features/manifest/sharedGraph';

describe('manifest resources', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves namespace from explicit data, data.parentId, and parent chains', () => {
    const ns = { id: 'ns-1', type: 'Namespace', data: { label: 'My Namespace' } };
    const dep = { id: 'dep-1', type: 'Deployment', parentId: 'ns-1', data: {} };
    const objDataParent = { id: 'obj-1', type: 'ConfigMap', data: { parentId: 'ns-1' } };
    const objChained = { id: 'obj-2', type: 'Secret', parentId: 'dep-1', data: {} };
    const objExplicit = { id: 'obj-3', type: 'ConfigMap', data: { namespace: 'Explicit NS' } };
    const orphan = { id: 'obj-4', type: 'ConfigMap', parentId: 'missing', data: {} };
    const nodeMap = new Map<string, any>([
      [ns.id, ns],
      [dep.id, dep],
      [objDataParent.id, objDataParent],
      [objChained.id, objChained],
      [objExplicit.id, objExplicit],
      [orphan.id, orphan],
    ]);

    expect(getNamespace(objDataParent, nodeMap)).toBe('my-namespace');
    expect(getNamespace(objChained, nodeMap)).toBe('my-namespace');
    expect(getNamespace(objExplicit, nodeMap)).toBe('explicit-ns');
    expect(getNamespace(orphan, nodeMap)).toBe('');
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

  it('preserves the configured Secret type and defaults empty values to Opaque', () => {
    const tlsSecret = {
      id: 'sec-tls',
      type: 'Secret',
      data: { label: 'tls', type: 'kubernetes.io/tls', secretData: [] },
    };
    expect(buildSecretManifest(tlsSecret, { name: 'tls' }).type).toBe('kubernetes.io/tls');

    const opaqueSecret = { id: 'sec-opaque', type: 'Secret', data: { label: 'opaque' } };
    expect(buildSecretManifest(opaqueSecret, { name: 'opaque' }).type).toBe('Opaque');
  });

  it('exports standalone Secret entries from secretData first and falls back to configData', () => {
    const both = {
      id: 'sec-both',
      type: 'Secret',
      data: {
        label: 'both',
        secretData: [{ key: 'OWN_KEY', value: 'a' }],
        configData: [{ key: 'LEGACY_KEY', value: 'b' }],
      },
    };
    expect(buildSecretManifest(both, { name: 'both' }).stringData).toEqual({ OWN_KEY: 'a' });

    const legacy = {
      id: 'sec-legacy',
      type: 'Secret',
      data: {
        label: 'legacy',
        configData: [{ key: 'LEGACY_KEY', value: 'b' }],
      },
    };
    expect(buildSecretManifest(legacy, { name: 'legacy' }).stringData).toEqual({ LEGACY_KEY: 'b' });
  });

  it('skips standalone HPA and VPA when the target workload has attached profiles', () => {
    const workload = {
      id: 'dep-1',
      type: 'Deployment',
      data: {
        label: 'web',
        hpas: [{ id: 'attached-hpa', name: 'attached-hpa', minReplicas: 1, maxReplicas: 3 }],
        vpas: [{ id: 'attached-vpa', name: 'attached-vpa', updateMode: 'Auto' }],
      },
    };
    const hpa = { id: 'hpa-1', type: 'HPA', data: { label: 'standalone-hpa', minReplicas: 1, maxReplicas: 3 } };
    const vpa = { id: 'vpa-1', type: 'VPA', data: { label: 'standalone-vpa', updateMode: 'Auto' } };
    const nodeMap = new Map([
      [workload.id, workload],
      [hpa.id, hpa],
      [vpa.id, vpa],
    ]);
    const sourceEdgeMap = new Map([
      [hpa.id, [{ source: hpa.id, target: workload.id }]],
      [vpa.id, [{ source: vpa.id, target: workload.id }]],
    ]);

    expect(buildHpaManifest(hpa, { name: 'standalone-hpa' }, nodeMap, sourceEdgeMap, new Map())).toBeNull();
    expect(buildVpaManifest(vpa, { name: 'standalone-vpa' }, nodeMap, sourceEdgeMap, new Map())).toBeNull();

    const emptyAttached = {
      ...workload,
      data: { label: 'web', hpas: [], vpas: [] },
    };
    const emptyMap = new Map([
      [workload.id, emptyAttached],
      [hpa.id, hpa],
      [vpa.id, vpa],
    ]);
    expect(buildHpaManifest(hpa, { name: 'standalone-hpa' }, emptyMap, sourceEdgeMap, new Map())).not.toBeNull();
    expect(buildVpaManifest(vpa, { name: 'standalone-vpa' }, emptyMap, sourceEdgeMap, new Map())).not.toBeNull();
  });

  it('uses the effective workload kind for standalone HPA and VPA targets', () => {
    const workload = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'web', workloadType: 'StatefulSet' },
    };
    const hpa = {
      id: 'hpa-1',
      type: 'HPA',
      data: { label: 'hpa', minReplicas: 1, maxReplicas: 3, targetCPU: 50 },
    };
    const vpa = { id: 'vpa-1', type: 'VPA', data: { label: 'vpa', updateMode: 'Auto' } };
    const nodeMap = new Map([
      [workload.id, workload],
      [hpa.id, hpa],
      [vpa.id, vpa],
    ]);
    const sourceEdgeMap = new Map([
      [hpa.id, [{ source: hpa.id, target: workload.id }]],
      [vpa.id, [{ source: vpa.id, target: workload.id }]],
    ]);

    expect(buildHpaManifest(hpa, { name: 'hpa' }, nodeMap, sourceEdgeMap, new Map())?.spec.scaleTargetRef.kind)
      .toBe('StatefulSet');
    expect(buildVpaManifest(vpa, { name: 'vpa' }, nodeMap, sourceEdgeMap, new Map())?.spec.targetRef.kind)
      .toBe('StatefulSet');
  });

  it('does not treat a StatefulSet switched to Deployment as a volume claim template owner', () => {
    const parent = { id: 'sts-1', type: 'StatefulSet', data: { workloadType: 'Deployment' } };
    const child = { id: 'pod-1', type: 'Pod', parentId: 'sts-1', data: {} };
    const nodeMap = new Map([[parent.id, parent], [child.id, child]]);
    const targetEdgeMap = new Map([['pvc-1', [{ source: 'pod-1', target: 'pvc-1' }]]]);

    expect(isStatefulSetVolumeClaimTemplate('pvc-1', nodeMap, targetEdgeMap)).toBe(false);
  });

  it('falls back to the workload node type when the effective kind becomes unavailable', () => {
    const makeDynamicWorkload = (id: string, label: string) => {
      let workloadTypeReads = 0;
      return {
        id,
        type: 'CustomWorkload',
        data: {
          label,
          get workloadType() {
            return workloadTypeReads++ === 0 ? 'Deployment' : undefined;
          },
        },
      };
    };

    const hpaWorkload = makeDynamicWorkload('dep-hpa-fallback', 'web');
    const hpa = { id: 'hpa-1', type: 'HPA', data: { label: 'hpa', minReplicas: 1, maxReplicas: 3 } };
    const hpaNodeMap = new Map([[hpaWorkload.id, hpaWorkload], [hpa.id, hpa]]);
    const hpaSourceEdges = new Map([[hpa.id, [{ source: hpa.id, target: hpaWorkload.id }]]]);

    expect(buildHpaManifest(hpa, { name: 'hpa' }, hpaNodeMap, hpaSourceEdges)?.spec.scaleTargetRef.kind)
      .toBe('CustomWorkload');

    const vpaWorkload = makeDynamicWorkload('dep-vpa-fallback', 'api');
    const vpa = { id: 'vpa-1', type: 'VPA', data: { label: 'vpa', updateMode: 'Auto' } };
    const vpaNodeMap = new Map([[vpaWorkload.id, vpaWorkload], [vpa.id, vpa]]);
    const vpaSourceEdges = new Map([[vpa.id, [{ source: vpa.id, target: vpaWorkload.id }]]]);

    expect(buildVpaManifest(vpa, { name: 'vpa' }, vpaNodeMap, vpaSourceEdges)?.spec.targetRef.kind)
      .toBe('CustomWorkload');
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

  it('exports a standalone Pod with replicas > 1 as a ReplicaSet to match UI auto-transform', () => {
    const podScaled = {
      id: 'pod-1',
      type: 'Pod',
      data: { label: 'web', image: 'nginx', replicas: 3 },
    };
    const manifest = buildPodOrDeploymentManifest(
      podScaled,
      { name: 'web' },
      'web',
      new Map(),
      new Map(),
      new Map([[podScaled.id, podScaled]])
    );
    expect(manifest.kind).toBe('ReplicaSet');

    const singlePod = { ...podScaled, data: { ...podScaled.data, replicas: 1 } };
    const podManifest = buildPodOrDeploymentManifest(
      singlePod,
      { name: 'web' },
      'web',
      new Map(),
      new Map(),
      new Map([[singlePod.id, singlePod]])
    );
    expect(podManifest.kind).toBe('Pod');
  });

  it('honors the workloadType selector over the original controller node type', () => {
    const statefulSet = {
      id: 'sts-1',
      type: 'StatefulSet',
      data: { label: 'web', replicas: 2, workloadType: 'Deployment' },
    };
    const deployment = buildPodOrDeploymentManifest(
      statefulSet,
      { name: 'web' },
      'web',
      new Map(),
      new Map(),
      new Map([[statefulSet.id, statefulSet]])
    );
    expect(deployment.kind).toBe('Deployment');

    const statefulDeployment = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'db', replicas: 2, workloadType: 'StatefulSet' },
    };
    const statefulManifest = buildPodOrDeploymentManifest(
      statefulDeployment,
      { name: 'db' },
      'db',
      new Map(),
      new Map(),
      new Map([[statefulDeployment.id, statefulDeployment]])
    );
    expect(statefulManifest.kind).toBe('StatefulSet');
  });

  it('falls back to the original node type when workloadType YAML toggle is off', () => {
    const deployment = {
      id: 'dep-1',
      type: 'Deployment',
      data: {
        label: 'web',
        replicas: 2,
        workloadType: 'StatefulSet',
        yamlSettings: { workloadType: false },
      },
    };
    const manifest = buildPodOrDeploymentManifest(
      deployment,
      { name: 'web' },
      'web',
      new Map(),
      new Map(),
      new Map([[deployment.id, deployment]])
    );
    expect(manifest.kind).toBe('Deployment');
  });
});
