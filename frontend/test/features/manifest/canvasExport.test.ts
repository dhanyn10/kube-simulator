import { describe, it, expect, vi } from 'vitest';
import { generateCanvasYaml } from '@/features/manifest';

describe('manifest / canvas export', () => {
  it('generates Kubernetes YAML manifests client-side when backend is absent', async () => {
    const mockNode = {
      id: 'pod-1',
      type: 'Pod',
      data: { label: 'my-pod', namespace: 'default' },
      position: { x: 0, y: 0 }
    };
    const result = await generateCanvasYaml([mockNode], []);
    expect(result).toContain('kind: Pod');
    expect(result).toContain('name: my-pod');
  });

  it('returns empty string for empty canvas', async () => {
    const result = await generateCanvasYaml([], []);
    expect(result).toBe('');
  });

  it('consistently uses client-side generation as single source of truth without backend IPC round-trips', async () => {
    const mockGenerateYaml = vi.fn().mockResolvedValue('unexpected-backend-output');
    (globalThis as any).go = {
      main: { App: { GenerateYaml: mockGenerateYaml } }
    };
    try {
      const mockNode = {
        id: 'svc-1',
        type: 'Service',
        data: { label: 'my-svc', namespace: 'default' },
        position: { x: 0, y: 0 }
      };
      const result = await generateCanvasYaml([mockNode], []);
      expect(result).toContain('kind: Service');
      expect(result).toContain('name: my-svc');
      expect(mockGenerateYaml).not.toHaveBeenCalled();
    } finally {
      delete (globalThis as any).go;
    }
  });
});
