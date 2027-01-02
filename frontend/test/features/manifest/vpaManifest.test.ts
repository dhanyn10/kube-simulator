import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { generateYamlClientSide } from '@/features/manifest';
import { buildAttachedVpaManifest } from '@/features/manifest/attached';
import { buildVpaManifest } from '@/features/manifest/resources';

const deploymentWithVpa = (updateMode: string, name = 'web-vpa') => ({
  id: 'dep-1',
  type: 'Deployment',
  data: {
    label: 'web',
    image: 'nginx:1.27',
    replicas: 1,
    vpas: [{ id: 'vpa-1', name, updateMode }],
  },
});

const parse = (yamlText: string) => (yaml.loadAll(yamlText) as any[]).filter(Boolean);
const findVpa = (docs: any[]) => docs.find((doc) => doc?.kind === 'VerticalPodAutoscaler');

describe('attached VerticalPodAutoscaler manifest', () => {
  it('emits autoscaling.k8s.io/v1 targeting the workload with updateMode Off', () => {
    const docs = parse(generateYamlClientSide([deploymentWithVpa('Off')], []));
    const vpa = findVpa(docs);

    expect(vpa).toBeDefined();
    expect(vpa.apiVersion).toBe('autoscaling.k8s.io/v1');
    expect(vpa.metadata.name).toBe('web-vpa');
    expect(vpa.spec.targetRef).toEqual({ apiVersion: 'apps/v1', kind: 'Deployment', name: 'web' });
    expect(vpa.spec.updatePolicy.updateMode).toBe('Off');
  });

  it('preserves a supported updateMode and defaults unknown values to Off', () => {
    const autoDocs = parse(generateYamlClientSide([deploymentWithVpa('Auto')], []));
    expect(findVpa(autoDocs).spec.updatePolicy.updateMode).toBe('Auto');

    const invalidItem = { id: 'vpa-2', name: 'web-vpa', updateMode: 'Bogus' };
    const manifest = buildAttachedVpaManifest(
      invalidItem,
      { id: 'dep-1', type: 'Deployment', data: { label: 'web' } },
      new Map()
    );
    expect(manifest?.spec.updatePolicy?.updateMode).toBe('Off');
  });

  it('returns null without a VPA item and includes the workload namespace metadata', () => {
    expect(
      buildAttachedVpaManifest(
        null,
        { id: 'dep-1', type: 'Deployment', data: { label: 'web' } },
        new Map()
      )
    ).toBeNull();

    const namespaceNode = { id: 'ns-1', type: 'Namespace', data: { label: 'prod' } };
    const deployment = {
      id: 'dep-1',
      type: 'Deployment',
      parentId: 'ns-1',
      data: { label: 'web' },
    };
    const nodeMap = new Map<string, any>([
      [namespaceNode.id, namespaceNode],
      [deployment.id, deployment],
    ]);

    const manifest = buildAttachedVpaManifest(
      { id: 'vpa-1', name: 'web-vpa', updateMode: 'Auto' },
      deployment,
      nodeMap
    );

    expect(manifest?.metadata).toEqual({ name: 'web-vpa', namespace: 'prod' });
  });

  it('skips a bare Pod target because a VPA cannot update a Pod directly', () => {
    const pod = {
      id: 'pod-1',
      type: 'Pod',
      data: { label: 'web', image: 'nginx', vpas: [{ id: 'vpa-1', name: 'web-vpa', updateMode: 'Off' }] },
    };
    const docs = parse(generateYamlClientSide([pod], []));

    expect(findVpa(docs)).toBeUndefined();
  });

  it('emits no VPA when no profile is attached', () => {
    const deployment = { id: 'dep-1', type: 'Deployment', data: { label: 'web', image: 'nginx', replicas: 1 } };
    const docs = parse(generateYamlClientSide([deployment], []));

    expect(findVpa(docs)).toBeUndefined();
  });

  it('emits a VPA for a standalone VPA node connected to a workload', () => {
    const deployment = { id: 'dep-1', type: 'Deployment', data: { label: 'web', image: 'nginx', replicas: 2 } };
    const vpaNode = { id: 'vpa-node-1', type: 'VPA', data: { label: 'web-vpa', updateMode: 'Auto' } };
    const edge = { id: 'e1', source: 'vpa-node-1', target: 'dep-1' };

    const docs = parse(generateYamlClientSide([deployment, vpaNode], [edge]));
    const vpa = findVpa(docs);

    expect(vpa).toBeDefined();
    expect(vpa.metadata.name).toBe('web-vpa');
    expect(vpa.spec.targetRef).toEqual({ apiVersion: 'apps/v1', kind: 'Deployment', name: 'web' });
    expect(vpa.spec.updatePolicy.updateMode).toBe('Auto');
  });

  it('exports only the attached VPA when a standalone VPA is also connected', () => {
    const deployment = deploymentWithVpa('Off', 'attached-vpa');
    const vpaNode = { id: 'vpa-node-1', type: 'VPA', data: { label: 'standalone-vpa', updateMode: 'Auto' } };
    const edge = { id: 'e1', source: 'vpa-node-1', target: 'dep-1' };

    const docs = parse(generateYamlClientSide([deployment, vpaNode], [edge]));
    const vpas = docs.filter((doc) => doc?.kind === 'VerticalPodAutoscaler');

    expect(vpas).toHaveLength(1);
    expect(vpas[0].metadata.name).toBe('attached-vpa');
  });

  it('skips a standalone VPA node with no connected workload', () => {
    const vpaNode = { id: 'vpa-node-1', type: 'VPA', data: { label: 'web-vpa', updateMode: 'Auto' } };
    const docs = parse(generateYamlClientSide([vpaNode], []));

    expect(findVpa(docs)).toBeUndefined();
  });
});

describe('standalone VPA manifest update modes', () => {
  const metadata = { name: 'web-vpa' };
  const deployment = { id: 'dep-1', type: 'Deployment', data: { label: 'web' } };

  const buildFor = (updateMode: string) => {
    const vpaNode = { id: 'vpa-1', type: 'VPA', data: { label: 'web-vpa', updateMode } };
    const nodeMap = new Map<string, any>([
      [vpaNode.id, vpaNode],
      [deployment.id, deployment],
    ]);
    const sourceEdgeMap = new Map([['vpa-1', [{ source: 'vpa-1', target: 'dep-1' }]]]);
    return buildVpaManifest(vpaNode, metadata, nodeMap, sourceEdgeMap);
  };

  it('maps Initial and Recreate update modes', () => {
    expect(buildFor('Initial')?.spec.updatePolicy?.updateMode).toBe('Initial');
    expect(buildFor('Recreate')?.spec.updatePolicy?.updateMode).toBe('Recreate');
  });

  it('falls back to Off for an unsupported update mode', () => {
    expect(buildFor('Bogus')?.spec.updatePolicy?.updateMode).toBe('Off');
  });

  it('returns null and falls back to the node id when there is no target or label', () => {
    const vpaNode = { id: 'vpa-no-label', type: 'VPA', data: {} };
    const manifest = buildVpaManifest(
      vpaNode,
      metadata,
      new Map([[vpaNode.id, vpaNode]]),
      new Map()
    );
    expect(manifest).toBeNull();
  });

  it('falls back to the target workload id when it has no label', () => {
    const vpaNode = { id: 'vpa-1', type: 'VPA', data: { label: 'web-vpa', updateMode: 'Off' } };
    const depNoLabel = { id: 'dep-1', type: 'Deployment', data: {} };
    const nodeMap = new Map<string, any>([
      [vpaNode.id, vpaNode],
      [depNoLabel.id, depNoLabel],
    ]);
    const sourceEdgeMap = new Map([['vpa-1', [{ source: 'vpa-1', target: 'dep-1' }]]]);

    const manifest = buildVpaManifest(vpaNode, metadata, nodeMap, sourceEdgeMap);
    expect(manifest?.spec.targetRef.name).toBe('dep-1');
  });
});
