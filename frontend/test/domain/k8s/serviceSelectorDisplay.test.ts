import { describe, it, expect } from 'vitest';
import {
  isMatchingServiceSelectorNode,
  resolveValidServiceSelectorDisplay,
} from '@/domain/k8s/serviceSelectorDisplay';
import { getNodeGraphIndex } from '@/domain/k8s/nodeGraphIndex';

const deployment = { id: 'dep-1', type: 'Deployment', data: { label: 'web-app' } };
const ingress = { id: 'ing-1', type: 'Ingress', data: { label: 'my-ingress' } };
const standalonePod = { id: 'pod-1', type: 'Pod', data: { label: 'standalone' } };
const childPod = { id: 'pod-2', type: 'Pod', parentId: 'dep-1', data: { label: 'web-app-pod' } };

describe('serviceSelectorDisplay', () => {
  it('matches controllers, standalone pods and LoadBalancer ingress targets only', () => {
    expect(isMatchingServiceSelectorNode(deployment, 'ClusterIP', 'web-app')).toBe(true);
    expect(isMatchingServiceSelectorNode(standalonePod, 'ClusterIP', 'standalone')).toBe(true);
    expect(isMatchingServiceSelectorNode(childPod, 'ClusterIP', 'web-app-pod')).toBe(false);
    expect(isMatchingServiceSelectorNode(ingress, 'ClusterIP', 'my-ingress')).toBe(false);
    expect(isMatchingServiceSelectorNode(ingress, 'LoadBalancer', 'my-ingress')).toBe(true);
  });

  it('resolves valid selectors through the cached graph index', () => {
    const nodeIndex = getNodeGraphIndex([deployment, ingress]);
    expect(resolveValidServiceSelectorDisplay({ selector: 'web-app' }, 'ClusterIP', nodeIndex)).toEqual({
      isSelectorValid: true,
      selectorText: 'web-app',
      isIngressTarget: false,
    });
    expect(resolveValidServiceSelectorDisplay({ selector: 'missing' }, 'ClusterIP', nodeIndex)).toEqual({
      isSelectorValid: false,
      selectorText: '---',
      isIngressTarget: false,
    });
  });

  it('prefers valid LoadBalancer ingressTargets over a single selector', () => {
    const nodeIndex = getNodeGraphIndex([ingress, deployment]);
    expect(
      resolveValidServiceSelectorDisplay(
        { selector: 'web-app', ingressTargets: ['my-ingress', 'missing'] },
        'LoadBalancer',
        nodeIndex
      )
    ).toEqual({ isSelectorValid: true, selectorText: 'my-ingress', isIngressTarget: true });
  });

  it('marks a valid LoadBalancer selector that points at an ingress label as an ingress target', () => {
    const nodeIndex = getNodeGraphIndex([ingress]);
    expect(resolveValidServiceSelectorDisplay({ selector: 'my-ingress' }, 'LoadBalancer', nodeIndex)).toEqual({
      isSelectorValid: true,
      selectorText: 'my-ingress',
      isIngressTarget: true,
    });
  });
});
