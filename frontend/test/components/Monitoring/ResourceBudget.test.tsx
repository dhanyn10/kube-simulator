import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResourceBudget } from '@/components/Monitoring/ResourceBudget';
import { useFlowStore } from '@/store';

describe('ResourceBudget', () => {
  it('renders correctly with resource limits', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 4,
        totalMemoryGB: 16,
        freeMemoryGB: 8,
        cpuUsage: 25
      },
      nodes: [
        { id: '1', type: 'Deployment', data: { cpuRequest: '1000m', cpuLimit: '2000m', memoryRequest: '1Gi', memoryLimit: '2Gi', replicas: 1 } },
        { id: '2', type: 'Pod', data: { cpuRequest: '500m', cpuLimit: '500m', memoryRequest: '512Mi', memoryLimit: '512Mi' } }
      ]
    });

    render(<ResourceBudget />);

    // Total CPU percent: OS (25%) + K8s Req (1500m/4000m = 37.5%) = 62.5% -> 63%
    expect(screen.getByText('63%')).toBeDefined();

    // CPU Req: 1000m + 500m = 1500m = 1.5 Cores
    expect(screen.getByText(/K8s Req: 1.5 Core/)).toBeDefined();

    // Memory Free: 8.0GB
    expect(screen.getByText('8.0GB')).toBeDefined();

    // Memory K8s Req: 1Gi + 512Mi = 1.5 Gi
    expect(screen.getByText(/K8s Req: 1.5 Gi/)).toBeDefined();
  });

  it('renders null when systemResources is missing', () => {
    useFlowStore.setState({
      systemResources: null,
      nodes: []
    });

    const { container } = render(<ResourceBudget />);
    expect(container.firstChild).toBeNull();
  });

  it('shows overload warning when usage is high', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 1,
        totalMemoryGB: 1,
        freeMemoryGB: 0.1,
        cpuUsage: 96
      },
      nodes: []
    });

    render(<ResourceBudget />);
    expect(screen.getByText('System Overload!')).toBeDefined();
    expect(screen.getByText(/CRITICAL: Potential usage exceeds host capacity!/)).toBeDefined();
  });

  it('skips child pods inside Deployment parent and shows missing limits warning', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 4,
        totalMemoryGB: 16,
        freeMemoryGB: 8,
        cpuUsage: 10
      },
      nodes: [
        { id: 'dep1', type: 'Deployment', data: { cpuRequest: '500m', replicas: 1 } },
        { id: 'child1', parentId: 'dep1', type: 'Pod', data: { cpuRequest: '500m' } },
        { id: 'svc1', type: 'Service', data: {} }
      ]
    });

    render(<ResourceBudget />);

    // Shows missing limits warning
    expect(screen.getByText(/Some nodes have no limits/)).toBeDefined();

    // CPU Req should only count parent Deployment (500m), skipping child1 and svc1
    expect(screen.getByText(/K8s Req: 500m/)).toBeDefined();
  });

  it('handles missing freeMemoryGB, missing CPU/RAM limits fallback to requests, and K8s limit overhead over 90%', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 1,
        totalMemoryGB: 1,
        freeMemoryGB: undefined as any,
        cpuUsage: 10
      },
      nodes: [
        { id: 'dep1', type: 'Deployment', data: { cpuRequest: '950m', memoryRequest: '950Mi', cpuLimit: '950m', memoryLimit: '950Mi' } }
      ]
    });

    render(<ResourceBudget />);

    expect(screen.getByText('System Overload!')).toBeDefined();
    expect(screen.getByText(/Free: 0\.0GB/)).toBeDefined();
  });

  it('covers calculateResourceTotals branches: non-workload nodes, child pod with non-controller parent, and missing cpu/mem limits individually', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 4,
        totalMemoryGB: 16,
        freeMemoryGB: 8,
        cpuUsage: 20
      },
      nodes: [
        // Non-workload node (Service)
        { id: 'svc1', type: 'Service', data: {} },

        // Child pod whose parent is a Namespace (non Deployment/ReplicaSet) -> included in totals
        { id: 'ns1', type: 'Namespace', data: {} },
        { id: 'pod-in-ns', parentId: 'ns1', type: 'Pod', data: { cpuRequest: '200m', memoryRequest: '256Mi', cpuLimit: '500m' } }, // missing memoryLimit only

        // Standalone pod with memoryLimit set but cpuLimit missing
        { id: 'pod-no-cpu-lim', type: 'Pod', data: { cpuRequest: '100m', memoryRequest: '128Mi', memoryLimit: '256Mi' } },

        // Workload with no type specified
        { id: 'no-type', data: {} }
      ] as any
    });

    render(<ResourceBudget />);

    // Shows missing limits warning
    expect(screen.getByText(/Some nodes have no limits/)).toBeDefined();

    // CPU Req: pod-in-ns (200m) + pod-no-cpu-lim (100m) = 300m
    expect(screen.getByText(/K8s Req: 300m/)).toBeDefined();
  });

  it('avoids NaN or Infinity when host resources report zero or non-finite values', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 0,
        totalMemoryGB: 0,
        freeMemoryGB: Number.NaN,
        cpuUsage: Number.NaN
      },
      nodes: [
        { id: 'dep1', type: 'Deployment', data: { cpuRequest: '500m', memoryRequest: '512Mi', cpuLimit: '1', memoryLimit: '1Gi' } }
      ] as any
    });

    render(<ResourceBudget />);

    expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  });

  it('shows used memory in the RAM usage header and keeps free memory in the footer', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 4,
        totalMemoryGB: 16,
        freeMemoryGB: 6,
        cpuUsage: 10
      },
      nodes: []
    });

    render(<ResourceBudget />);

    expect(screen.getByText('10.0GB')).toBeDefined();
    expect(screen.getByText(/Free: 6\.0GB/)).toBeDefined();
  });

  it('handles orphan child pod with non-existent parentId and totalMemPercent over 95%', () => {
    useFlowStore.setState({
      systemResources: {
        cpuCores: 4,
        totalMemoryGB: 16,
        freeMemoryGB: 0.5, // Used memory = 15.5GB / 16GB = 96.875% > 95%
        cpuUsage: 10
      },
      nodes: [
        // Orphan pod pointing to non-existent parent ID
        { id: 'orphan-pod', parentId: 'non-existent-id', type: 'Pod', data: { cpuRequest: '100m', memoryRequest: '128Mi', cpuLimit: '100m', memoryLimit: '128Mi' } }
      ] as any
    });

    render(<ResourceBudget />);

    expect(screen.getByText('System Overload!')).toBeDefined();
  });
});
