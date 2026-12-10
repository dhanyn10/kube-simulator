import { describe, expect, it } from 'vitest';
import {
  RESOURCE_TYPE_KEY_MAP,
  extractAllOverviewItems,
  getResourceOverviewMeta,
} from '@/activities/modals/attachedResourceOverviewHelpers';

describe('attachedResourceOverviewHelpers — VPA', () => {
  it('maps the VPA type to the vpas node key', () => {
    expect(RESOURCE_TYPE_KEY_MAP.VPA).toBe('vpas');
  });

  it('returns VPA overview metadata', () => {
    const meta = getResourceOverviewMeta('VPA', 2);
    expect(meta.resourceKey).toBe('vpas');
    expect(meta.logResourceName).toBe('VPA');
    expect(meta.title).toContain('Vertical');
    expect(meta.subtitle).toContain('2');
  });

  it('extracts attached and saved VPA profiles', () => {
    const nodes = [
      {
        id: 'dep-1',
        type: 'Deployment',
        data: { label: 'web', vpas: [{ id: 'v1', name: 'web-vpa', updateMode: 'Off' }] },
      },
    ];

    const attached = extractAllOverviewItems(nodes as any, 'VPA');
    expect(attached).toHaveLength(1);
    expect(attached[0].name).toBe('web-vpa');
    expect(attached[0].ownerNode.id).toBe('dep-1');

    const savedOnly = extractAllOverviewItems([], 'VPA', [
      { id: 'v2', name: 'lib-vpa', updateMode: 'Auto' } as any,
    ]);
    expect(savedOnly).toHaveLength(1);
    expect(savedOnly[0].ownerNode.id).toBe('cluster-storage');
  });
});
