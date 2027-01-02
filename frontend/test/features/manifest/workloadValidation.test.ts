import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { generateYamlClientSide } from '@/features/manifest';

const generateDocs = (nodes: any[]) =>
  yaml.loadAll(generateYamlClientSide(nodes, [])) as any[];

describe('workload manifest validation', () => {
  it('omits invalid container ports and keeps valid ones', () => {
    const nodes = [
      { id: 'bad-port', type: 'Pod', data: { label: 'bad-port', image: 'nginx', port: 'abc' } },
      { id: 'wide-port', type: 'Deployment', data: { label: 'wide-port', image: 'nginx', replicas: 1, port: 70000 } },
      { id: 'ok-port', type: 'Deployment', data: { label: 'ok-port', image: 'nginx', replicas: 1, port: '8080' } },
    ];

    const docs = generateDocs(nodes);
    const badPod = docs.find((doc) => doc?.metadata?.name === 'bad-port');
    const wideDep = docs.find((doc) => doc?.metadata?.name === 'wide-port');
    const okDep = docs.find((doc) => doc?.metadata?.name === 'ok-port');

    expect(badPod.spec.containers[0].ports).toBeUndefined();
    expect(wideDep.spec.template.spec.containers[0].ports).toBeUndefined();
    expect(okDep.spec.template.spec.containers[0].ports).toEqual([{ containerPort: 8080 }]);
  });

  it('normalizes replicas to non-negative integers with safe fallbacks', () => {
    const nodes = [
      { id: 'neg', type: 'Deployment', data: { label: 'neg-dep', image: 'nginx', replicas: -3 } },
      { id: 'frac', type: 'ReplicaSet', data: { label: 'frac-rs', image: 'nginx', replicas: 2.9 } },
      { id: 'nan', type: 'Deployment', data: { label: 'nan-dep', image: 'nginx', replicas: 'invalid' } },
      { id: 'zero', type: 'StatefulSet', data: { label: 'zero-ss', image: 'nginx', replicas: 0 } },
      { id: 'str', type: 'StatefulSet', data: { label: 'str-ss', image: 'nginx', replicas: '3' } },
    ];

    const docs = generateDocs(nodes);
    const byName = (name: string) => docs.find((doc) => doc?.metadata?.name === name);

    expect(byName('neg-dep').spec.replicas).toBe(0);
    expect(byName('frac-rs').spec.replicas).toBe(2);
    expect(byName('nan-dep').spec.replicas).toBe(1);
    expect(byName('zero-ss').spec.replicas).toBe(0);
    expect(byName('str-ss').spec.replicas).toBe(3);
  });
});
