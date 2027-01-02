import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { generateYamlClientSide } from '@/features/manifest';

describe('RBAC manifest fallback behavior', () => {
  it('does not invent default rules for empty Role nodes or attached roles', () => {
    const nodes = [
      { id: 'role-node', type: 'Role', data: { label: 'empty-node-role', rules: [] } },
      {
        id: 'dep-1',
        type: 'Deployment',
        data: {
          label: 'web',
          image: 'nginx',
          replicas: 1,
          roles: [{ id: 'r1', name: 'empty-attached-role', rules: [] }],
        },
      },
    ];

    const docs = yaml.loadAll(generateYamlClientSide(nodes, [])) as any[];
    const roles = docs.filter((doc) => doc?.kind === 'Role' || doc?.kind === 'ClusterRole');

    expect(roles).toHaveLength(2);
    for (const role of roles) {
      expect(role.rules).toEqual([]);
    }
    expect(generateYamlClientSide(nodes, [])).not.toContain('resources:\n      - pods');
  });

  it('does not invent a fake app-user subject for an attached RoleBinding', () => {
    const nodes = [
      {
        id: 'dep-1',
        type: 'Deployment',
        data: {
          label: 'web',
          image: 'nginx',
          replicas: 1,
          roleBindings: [{ id: 'rb1', name: 'empty-binding', roleRef: 'empty-role', subjects: [] }],
        },
      },
    ];

    const yamlOutput = generateYamlClientSide(nodes, []);
    const docs = yaml.loadAll(yamlOutput) as any[];
    const binding = docs.find((doc) => doc?.kind === 'RoleBinding');

    expect(binding).toBeDefined();
    expect(binding.subjects).toEqual([]);
    expect(yamlOutput).not.toContain('app-user');
  });
});
