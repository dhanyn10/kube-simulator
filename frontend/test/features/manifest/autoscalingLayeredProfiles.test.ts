import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { generateYamlClientSide } from '@/features/manifest';

describe('layered attached HPA/VPA manifest export', () => {
  it('exports one merged HPA and one merged VPA per workload using lower profiles', () => {
    const nodes = [
      {
        id: 'dep-layered',
        type: 'Deployment',
        data: {
          label: 'web',
          image: 'nginx',
          replicas: 2,
          hpas: [
            { id: 'h1', name: 'top-hpa', minReplicas: 2, maxReplicas: 5, targetCPU: 80, targetMemory: 70 },
            { id: 'h2', name: 'bottom-hpa', minReplicas: 1, maxReplicas: 8, targetCPU: 60 },
          ],
          vpas: [
            { id: 'v1', name: 'top-vpa', updateMode: 'Off' },
            { id: 'v2', name: 'bottom-vpa', updateMode: 'Auto' },
          ],
        },
      },
    ];

    const docs = yaml.loadAll(generateYamlClientSide(nodes, [])) as any[];
    const hpas = docs.filter((doc) => doc?.kind === 'HorizontalPodAutoscaler');
    const vpas = docs.filter((doc) => doc?.kind === 'VerticalPodAutoscaler');

    expect(hpas).toHaveLength(1);
    expect(hpas[0].metadata.name).toBe('bottom-hpa');
    expect(hpas[0].spec.minReplicas).toBe(1);
    expect(hpas[0].spec.maxReplicas).toBe(8);
    expect(hpas[0].spec.metrics).toEqual([
      { type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: 60 } } },
      { type: 'Resource', resource: { name: 'memory', target: { type: 'Utilization', averageUtilization: 70 } } },
    ]);

    expect(vpas).toHaveLength(1);
    expect(vpas[0].metadata.name).toBe('bottom-vpa');
    expect(vpas[0].spec.updatePolicy.updateMode).toBe('Auto');
  });
});
