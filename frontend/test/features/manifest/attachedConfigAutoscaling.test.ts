import { describe, expect, it } from 'vitest';
import {
  buildAttachedHpaManifest,
  buildAttachedSecretManifest,
  buildAttachedVpaManifest,
} from '@/features/manifest/attached';

describe('attachedConfigAutoscaling fallbacks', () => {
  it('omits HPA metrics and falls back to the node id when CPU or names are missing', () => {
    const deployment = { id: 'deploy-id', type: 'Deployment', data: {} };

    const zeroCpuHpa = buildAttachedHpaManifest(
      { name: '', minReplicas: 1, maxReplicas: 3, targetCPU: 0 },
      deployment,
      new Map()
    );
    expect(zeroCpuHpa?.metadata.name).toBe('deploy-id-hpa');
    expect(zeroCpuHpa?.spec.metrics).toBeUndefined();
    expect(zeroCpuHpa?.spec.scaleTargetRef.name).toBe('deploy-id');

    const nonFiniteCpuHpa = buildAttachedHpaManifest(
      { name: 'finite-hpa', targetCPU: 'not-a-number' },
      { id: 'deploy-2', type: 'Deployment', data: { label: 'api' } },
      new Map()
    );
    expect(nonFiniteCpuHpa?.spec.metrics).toBeUndefined();
  });

  it('falls back to node ids and labels for attached VPA names', () => {
    const unlabeledDeployment = { id: 'deploy-vpa', type: 'Deployment', data: {} };
    const unlabeledManifest = buildAttachedVpaManifest(
      { name: '', updateMode: 'Off' },
      unlabeledDeployment,
      new Map()
    );
    expect(unlabeledManifest?.metadata.name).toBe('deploy-vpa-vpa');
    expect(unlabeledManifest?.spec.targetRef.name).toBe('deploy-vpa');

    const labeledManifest = buildAttachedVpaManifest(
      { name: '', updateMode: 'Auto' },
      { id: 'deploy-labeled', type: 'Deployment', data: { label: 'web' } },
      new Map()
    );
    expect(labeledManifest?.metadata.name).toBe('web-vpa');
    expect(labeledManifest?.spec.updatePolicy?.updateMode).toBe('Auto');
  });

  it('uses the effective workload kind for attached HPA and VPA targets', () => {
    const switchedDeployment = {
      id: 'dep-1',
      type: 'Deployment',
      data: { label: 'web', workloadType: 'StatefulSet' },
    };
    expect(
      buildAttachedHpaManifest({ name: 'hpa', minReplicas: 1, maxReplicas: 3 }, switchedDeployment, new Map())
        ?.spec.scaleTargetRef.kind
    ).toBe('StatefulSet');
    expect(
      buildAttachedVpaManifest({ name: 'vpa', updateMode: 'Off' }, switchedDeployment, new Map())
        ?.spec.targetRef.kind
    ).toBe('StatefulSet');

    const switchedStatefulSet = {
      id: 'sts-1',
      type: 'StatefulSet',
      data: { label: 'db', workloadType: 'Deployment' },
    };
    expect(
      buildAttachedHpaManifest({ name: 'hpa', minReplicas: 1, maxReplicas: 3 }, switchedStatefulSet, new Map())
        ?.spec.scaleTargetRef.kind
    ).toBe('Deployment');
    expect(
      buildAttachedVpaManifest({ name: 'vpa', updateMode: 'Off' }, switchedStatefulSet, new Map())
        ?.spec.targetRef.kind
    ).toBe('Deployment');
  });

  it('preserves the configured type for attached Secrets', () => {
    const secret = buildAttachedSecretManifest(
      { name: 'tls', type: 'kubernetes.io/tls', secretData: [] },
      { id: 'dep-1', type: 'Deployment', data: { label: 'web' } },
      new Map()
    );
    expect(secret?.type).toBe('kubernetes.io/tls');
  });
});
