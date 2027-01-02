import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { propagateServicePortToIngresses } from '@/features/nodes/nodeUpdateHelpers';
import { useFlowStore } from '@/store';

const serviceNode = (port = 80): Node => ({
  id: 'svc-1',
  type: 'Service',
  position: { x: 0, y: 0 },
  data: { label: 'web-svc', port },
} as Node);

describe('propagateServicePortToIngresses', () => {
  it('updates Ingress backend port and matching ingressPaths rows when Service port changes', () => {
    const service = serviceNode(80);
    const ingress = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: {
        label: 'ing',
        backendServiceName: 'web-svc',
        servicePort: 80,
        ingressPaths: [
          { id: 'p1', path: '/', serviceName: 'web-svc', servicePort: 80 },
          { id: 'p2', path: '/other', serviceName: 'api-svc', servicePort: 90 },
        ],
      },
    } as Node;

    const result = propagateServicePortToIngresses(
      service,
      service.data,
      { port: 8080 },
      { ...service.data, port: 8080 } as any,
      [service, ingress],
      []
    );
    const updated = result.find((node) => node.id === 'ing-1')!;
    expect(updated.data.servicePort).toBe(8080);
    expect((updated.data.ingressPaths as any[])[0].servicePort).toBe(8080);
    expect((updated.data.ingressPaths as any[])[1].servicePort).toBe(90);
  });

  it('updates a connected Ingress without an explicit backend service name', () => {
    const service = serviceNode(80);
    const ingress = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: { label: 'ing', servicePort: 80 },
    } as Node;
    const edges: Edge[] = [{ id: 'e1', source: 'svc-1', target: 'ing-1' }];

    const result = propagateServicePortToIngresses(
      service,
      service.data,
      { port: 9090 },
      { ...service.data, port: 9090 } as any,
      [service, ingress],
      edges
    );
    expect(result.find((node) => node.id === 'ing-1')!.data.servicePort).toBe(9090);
  });

  it('returns the original nodes for non-Service targets or non-port updates', () => {
    const nodes: Node[] = [serviceNode(80)];
    const service = nodes[0];
    expect(propagateServicePortToIngresses(service, service.data, { targetPort: 90 }, service.data as any, nodes, [])).toBe(nodes);
    expect(propagateServicePortToIngresses(
      { ...service, type: 'Deployment' },
      service.data,
      { port: 8080 },
      service.data as any,
      nodes,
      []
    )).toBe(nodes);
  });

  it('propagates Service port changes through the flow store updateNodeData action', () => {
    const service = serviceNode(80);
    const ingress = {
      id: 'ing-1',
      type: 'Ingress',
      position: { x: 0, y: 0 },
      data: {
        label: 'ing',
        backendServiceName: 'web-svc',
        servicePort: 80,
        ingressPaths: [{ id: 'p1', path: '/', serviceName: 'web-svc', servicePort: 80 }],
      },
    } as Node;
    useFlowStore.setState({ nodes: [service, ingress], edges: [] });

    useFlowStore.getState().updateNodeData('svc-1', { port: 8080 });

    const updated = useFlowStore.getState().nodes.find((node) => node.id === 'ing-1')!;
    expect(updated.data.servicePort).toBe(8080);
    expect((updated.data.ingressPaths as any[])[0].servicePort).toBe(8080);
  });
});
