import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { generateYamlClientSide } from '@/features/manifest';

describe('manifest name fallbacks', () => {
  it('keeps metadata names and references non-empty for invalid labels', () => {
    const nodes = [
      { id: 'ns-bad', type: 'Namespace', data: { label: '!!!' } },
      {
        id: 'dep-bad',
        type: 'Deployment',
        parentId: 'ns-bad',
        data: {
          label: '🔥🔥',
          image: 'nginx',
          replicas: 1,
        },
      },
      {
        id: 'dep-attached-bad',
        type: 'Deployment',
        data: {
          label: '###',
          image: 'nginx',
          replicas: 1,
          hpas: [{ id: 'hpa-attached', name: '', minReplicas: 1, maxReplicas: 3, targetCPU: 60 }],
        },
      },
      {
        id: 'svc-bad',
        type: 'Service',
        parentId: 'ns-bad',
        data: { label: '---', port: 80 },
      },
      {
        id: 'ing-bad',
        type: 'Ingress',
        parentId: 'ns-bad',
        data: { label: '###' },
      },
      {
        id: 'pvc-bad',
        type: 'PVC',
        parentId: 'ns-bad',
        data: { label: '***', storageCapacity: '1Gi' },
      },
      {
        id: 'cm-bad',
        type: 'ConfigMap',
        parentId: 'ns-bad',
        data: { label: '...', configData: [{ key: 'MODE', value: 'prod' }] },
      },
      {
        id: 'role-bad',
        type: 'Role',
        parentId: 'ns-bad',
        data: { label: '???', assignedUsers: ['alice'], rules: [] },
      },
      {
        id: 'hpa-node-bad',
        type: 'HPA',
        parentId: 'ns-bad',
        data: { label: '$$$', targetCPU: 60, minReplicas: 1, maxReplicas: 4 },
      },
    ];
    const edges = [
      { id: 'e1', source: 'svc-bad', target: 'dep-bad' },
      { id: 'e2', source: 'cm-bad', target: 'dep-bad' },
      { id: 'e3', source: 'dep-bad', target: 'pvc-bad' },
      { id: 'e4', source: 'svc-bad', target: 'ing-bad' },
      { id: 'e5', source: 'hpa-node-bad', target: 'dep-bad' },
    ];

    const docs = yaml.loadAll(generateYamlClientSide(nodes, edges)) as any[];
    const byKind = (kind: string) => docs.filter((doc) => doc?.kind === kind);

    expect(byKind('Namespace')[0].metadata.name).toBe('ns-bad');
    const deployment = byKind('Deployment').find((doc) => doc.metadata.name === 'dep-bad');
    expect(deployment).toBeDefined();
    expect(deployment.metadata.name).toBe('dep-bad');
    expect(deployment.metadata.namespace).toBe('ns-bad');
    expect(deployment.spec.template.spec.containers[0].env[0].valueFrom.configMapKeyRef.name).toBe('cm-bad');

    const service = byKind('Service')[0];
    expect(service.metadata.name).toBe('svc-bad');
    expect(service.metadata.namespace).toBe('ns-bad');
    expect(service.spec.selector.app).toBe('dep-bad');

    const ingress = byKind('Ingress')[0];
    expect(ingress.metadata.name).toBe('ing-bad');
    expect(ingress.spec.rules[0].http.paths[0].backend.service.name).toBe('svc-bad');

    const pvc = byKind('PersistentVolumeClaim')[0];
    expect(pvc.metadata.name).toBe('pvc-bad');
    expect(deployment.spec.template.spec.volumes[0].persistentVolumeClaim.claimName).toBe('pvc-bad');

    expect(byKind('ConfigMap')[0].metadata.name).toBe('cm-bad');
    const role = byKind('Role')[0];
    const binding = byKind('RoleBinding')[0];
    expect(role.metadata.name).toBe('role-bad');
    expect(binding.metadata.name).toBe('role-bad-binding');
    expect(binding.roleRef.name).toBe('role-bad');

    const hpaDocs = byKind('HorizontalPodAutoscaler');
    expect(hpaDocs.map((doc) => doc.metadata.name)).toEqual(['dep-attached-bad-hpa', 'hpa-node-bad']);
    expect(hpaDocs.find((doc) => doc.metadata.name === 'dep-attached-bad-hpa').spec.scaleTargetRef.name)
      .toBe('dep-attached-bad');
    expect(hpaDocs.find((doc) => doc.metadata.name === 'hpa-node-bad').spec.scaleTargetRef.name)
      .toBe('dep-bad');
    expect(generateYamlClientSide(nodes, edges)).not.toMatch(/name:\s*(""|'')/);
  });
});
