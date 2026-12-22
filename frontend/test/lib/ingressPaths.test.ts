import { describe, it, expect } from 'vitest';
import {
  createSingleIngressPathPatch,
  getDuplicateIngressPaths,
  getIngressPathError,
  getIngressPathRowErrors,
  getIngressPortError,
  getIngressServiceError,
  haveIngressPathsChanged,
  resolveIngressClusterIpServices,
  resolveIngressNamespaceId,
} from '@/features/config/ingressPaths';

describe('ingressPaths', () => {
  describe('resolveIngressNamespaceId', () => {
    it('prefers the node parentId, then data.parentId, then null', () => {
      expect(resolveIngressNamespaceId({ parentId: 'ns-1', data: { parentId: 'ns-2' } })).toBe('ns-1');
      expect(resolveIngressNamespaceId({ data: { parentId: 'ns-2' } })).toBe('ns-2');
      expect(resolveIngressNamespaceId({})).toBeNull();
      expect(resolveIngressNamespaceId(null)).toBeNull();
    });
  });

  describe('resolveIngressClusterIpServices', () => {
    const service = (id: string, data: Record<string, any> = {}, parentId?: string) => ({
      id,
      type: 'Service',
      data,
      ...(parentId ? { parentId } : {}),
    });

    it('filters to ClusterIP services in the selected namespace', () => {
      const nodes = [
        service('svc-a', { label: 'web' }, 'ns-1'),
        service('svc-b', { label: 'api' }, 'ns-2'),
        { id: 'ing', type: 'Ingress', data: {} },
        service('svc-nodeport', { serviceType: 'NodePort' }, 'ns-1'),
      ];

      const result = resolveIngressClusterIpServices({ parentId: 'ns-1' }, nodes);
      expect(result.clusterIpServices.map((s) => s.id)).toEqual(['svc-a']);
      expect(result.availableServiceNames).toEqual(['web']);
    });

    it('uses the default serviceType and accepts services without a namespace', () => {
      const nodes = [
        service('svc-default'),
        service('svc-parentless', { label: '' }, ''),
        service('svc-other', {}, 'ns-9'),
      ];

      const result = resolveIngressClusterIpServices({ data: {} }, nodes);
      // Defaults to ClusterIP; un-namespaced services survive the empty-namespace filter.
      expect(result.clusterIpServices.map((s) => s.id)).toEqual(['svc-default', 'svc-parentless']);
      // Empty label falls back to the service id.
      expect(result.availableServiceNames).toEqual(['svc-default', 'svc-parentless']);
    });

    it('filters out namespaced services when the ingress has no namespace', () => {
      const nodes = [service('svc-ns', {}, 'ns-1')];
      expect(resolveIngressClusterIpServices({}, nodes).clusterIpServices).toEqual([]);
    });
  });

  describe('getDuplicateIngressPaths', () => {
    it('returns normalized duplicate paths and treats missing paths as /', () => {
      const duplicates = getDuplicateIngressPaths([
        { path: '/a' },
        { path: '/a' },
        {},
        { path: '/' },
      ]);
      expect([...duplicates]).toEqual(['/a', '/']);
    });

    it('returns an empty set when every path is unique', () => {
      expect(getDuplicateIngressPaths([{ path: '/a' }, { path: '/b' }]).size).toBe(0);
    });
  });

  describe('getIngressPathError', () => {
    it('returns undefined for an empty path', () => {
      expect(getIngressPathError('   ')).toBeUndefined();
    });

    it('rejects query strings and fragments', () => {
      expect(getIngressPathError('/a?b=1')).toBe('Query strings and fragments are not allowed.');
      expect(getIngressPathError('/a#b')).toBe('Query strings and fragments are not allowed.');
    });

    it('rejects spaces', () => {
      expect(getIngressPathError('/a b')).toBe('Spaces are not allowed.');
    });

    it('rejects double slashes and accepts a valid path without a leading slash', () => {
      expect(getIngressPathError('/a//b')).toBe('Use a single slash between segments.');
      expect(getIngressPathError('/a/b')).toBeUndefined();
      expect(getIngressPathError('a/b')).toBeUndefined();
    });
  });

  describe('getIngressPortError', () => {
    it('rejects non-integers and out-of-range ports', () => {
      expect(getIngressPortError('abc')).toBe('Port must be an integer between 1 and 65535.');
      expect(getIngressPortError(0)).toBe('Port must be an integer between 1 and 65535.');
      expect(getIngressPortError(70000)).toBe('Port must be an integer between 1 and 65535.');
      expect(getIngressPortError(1.5)).toBe('Port must be an integer between 1 and 65535.');
    });

    it('accepts a valid port', () => {
      expect(getIngressPortError(8080)).toBeUndefined();
    });
  });

  describe('getIngressServiceError', () => {
    it('reports missing and unavailable services', () => {
      expect(getIngressServiceError('', ['web'])).toBe('Select a target Service.');
      expect(getIngressServiceError('api', ['web'])).toBe('Service is not available in this namespace.');
      expect(getIngressServiceError('web', ['web'])).toBeUndefined();
    });
  });

  describe('getIngressPathRowErrors', () => {
    it('collects per-field errors and falls back to empty strings', () => {
      expect(getIngressPathRowErrors({}, ['web'])).toEqual({
        path: undefined,
        port: 'Port must be an integer between 1 and 65535.',
        service: 'Select a target Service.',
      });
    });

    it('returns undefined fields for a valid row', () => {
      expect(
        getIngressPathRowErrors({ path: '/a', servicePort: 80, serviceName: 'web' }, ['web'])
      ).toEqual({ path: undefined, port: undefined, service: undefined });
    });
  });

  describe('haveIngressPathsChanged', () => {
    it('detects length differences', () => {
      expect(haveIngressPathsChanged([{ path: '/a' }], [])).toBe(true);
    });

    it('returns false for identical rows', () => {
      const rows = [{ id: '1', path: '/a', pathType: 'Prefix', serviceName: 'web', servicePort: 80 }];
      expect(haveIngressPathsChanged(rows, rows)).toBe(false);
    });

    it('detects a missing previous row', () => {
      expect(haveIngressPathsChanged([{ path: '/a' }], [undefined as any])).toBe(true);
    });

    it('detects changes in path, pathType, serviceName, and servicePort', () => {
      const base = { path: '/a', pathType: 'Prefix', serviceName: 'web', servicePort: 80 };
      expect(haveIngressPathsChanged([{ ...base, path: '/b' }], [base])).toBe(true);
      expect(haveIngressPathsChanged([{ ...base, pathType: 'Exact' }], [base])).toBe(true);
      expect(haveIngressPathsChanged([{ ...base, serviceName: 'api' }], [base])).toBe(true);
      expect(haveIngressPathsChanged([{ ...base, servicePort: 81 }], [base])).toBe(true);
    });
  });

  describe('createSingleIngressPathPatch', () => {
    it('reuses the first path row values when they exist', () => {
      const patch = createSingleIngressPathPatch(
        {
          ingressPaths: [
            { id: 'row-1', pathType: 'Exact', serviceName: 'web', servicePort: 8080 },
            { id: 'row-2' },
          ],
        },
        '/new'
      );

      expect(patch.ingressPath).toBe('/new');
      expect(patch.ingressPaths).toEqual([
        { id: 'row-1', path: '/new', pathType: 'Exact', serviceName: 'web', servicePort: 8080 },
      ]);
    });

    it('falls back to generated id, Prefix, backend service, and port 80', () => {
      const patch = createSingleIngressPathPatch(
        { ingressPaths: [{ id: '', pathType: '', serviceName: '', servicePort: 0 }], backendServiceName: 'api', servicePort: 0 },
        'health'
      );

      expect(patch.ingressPath).toBe('/health');
      const rows = patch.ingressPaths as any[];
      expect(rows[0].id).toMatch(/^[a-z0-9]+$/);
      expect(rows[0].pathType).toBe('Prefix');
      expect(rows[0].serviceName).toBe('api');
      expect(rows[0].servicePort).toBe(80);
    });

    it('handles missing ingressPaths data with backend fallbacks', () => {
      const patch = createSingleIngressPathPatch(undefined, '/raw');
      const rows = patch.ingressPaths as any[];
      expect(rows[0].serviceName).toBe('');
      expect(rows[0].servicePort).toBe(80);
    });
  });
});
