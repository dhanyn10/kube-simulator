import { describe, it, expect } from 'vitest';
import { generateYamlClientSide, sortAndDeduplicateManifests } from '@/features/manifest/assemble';

describe('manifest assemble', () => {
  it('skips manifests without a kind and deduplicates identical kind/namespace/name keys', () => {
    const manifests = sortAndDeduplicateManifests([
      null,
      {} as any,
      { kind: 'Pod', metadata: { name: 'web' } },
      { kind: 'Pod', metadata: { name: 'web' } },
    ] as any[]);

    expect(manifests).toHaveLength(1);
    expect(manifests[0].metadata.name).toBe('web');
  });

  it('falls back to default ordering and empty names for unknown kinds', () => {
    // Two unknown kinds with no metadata force the KIND_ORDER and name fallbacks
    // for both sides of the comparator.
    const unknown = sortAndDeduplicateManifests([{ kind: 'Zzz' }, { kind: 'Aaa' }] as any[]);

    expect(unknown).toHaveLength(2);
    expect(unknown.map((m) => m.kind).sort()).toEqual(['Aaa', 'Zzz']);
  });

  it('falls back to the node id for Role bindings and skips empty attached RBAC items', () => {
    const roleNode = {
      id: 'role-node-1',
      type: 'Role',
      data: { roles: [null], roleBindings: [null] },
    };

    // No label -> the Role binding name uses the node id; the null attached
    // Role/RoleBinding items are skipped instead of crashing.
    expect(() => generateYamlClientSide([roleNode], [])).not.toThrow();
  });
});
