import { describe, it, expect } from 'vitest';
import {
  buildIngressRulePaths,
  collectConnectedIngressServices,
} from '@/features/manifest/ingressHelpers';

describe('ingressHelpers edge branches', () => {
  it('derives paths from connected services including names without a -service suffix', () => {
    const paths = buildIngressRulePaths(
      {},
      [
        { name: 'api', port: 8080 },
        { name: 'web-service', port: 80 },
      ],
      'fallback',
      80
    );

    expect(paths.map((entry) => entry.path)).toEqual(['/api', '/web']);
    expect(paths[0].backend.service).toEqual({ name: 'api', port: { number: 8080 } });
  });

  it('skips rules whose service name sanitizes to an empty string', () => {
    const paths = buildIngressRulePaths(
      { ingressPaths: [{ path: '/skip', serviceName: '!!!' }] },
      [],
      '',
      80
    );

    expect(paths).toEqual([]);
  });

  it('handles ingress nodes without an id and omitted target edge map', () => {
    expect(
      collectConnectedIngressServices({}, new Map(), new Map())
    ).toEqual([]);
  });

  it('ignores service targets with no id or label', () => {
    const nodeMap = new Map([
      ['svc', { type: 'Service' }],
    ]);
    const sourceEdgeMap = new Map([
      ['ing', [{ target: 'svc' }]],
    ]);

    expect(
      collectConnectedIngressServices({ id: 'ing' }, nodeMap, sourceEdgeMap)
    ).toEqual([]);
  });
});
