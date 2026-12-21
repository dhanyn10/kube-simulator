import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const capitalize = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

/**
 * Architecture guard (Wave 0 of the screaming-architecture rollout).
 *
 * The `terminal` feature now lives in `src/features/terminal`. Legacy paths
 * (`src/activities/terminal`, `src/components/Terminal`) are kept only as
 * re-export shims so existing importers keep working while they migrate.
 *
 * These tests fail if new code starts depending on the legacy paths again,
 * which would silently cancel the migration.
 */

const SRC = join(__dirname, '../../src');
const TEST = join(__dirname, '../../test');

/** Features that have been migrated and must be imported via `@/features/<name>`. */
const MIGRATED_FEATURES = [
  'terminal', 'edges', 'workload', 'nodes', 'menubar', 'monitoring', 'layout', 'config', 'ui', 'iam', 'modals',
  'simulation', 'manifest', 'canvas', 'logging',
] as const;

const LEGACY_PATHS: Record<string, string> = {
  terminal: '@/activities/terminal|@/components/Terminal',
  edges: '@/activities/edges|@/components/Edges',
  workload: '@/activities/workload|@/components/Workload|@/lib/hpaConfig|@/lib/hpaItems|@/lib/vpaItems|'
    + '@/lib/vpaRecommendation|@/lib/vpaSimulation|@/lib/vpaHistoryStorage|'
    + '@/lib/resourceLimitHelpers|@/lib/resourceLimitItems',
  nodes: '@/activities/nodes|@/components/Nodes|@/store/handlers/nodeActions|'
    + '@/store/handlers/nodeClipboardHandlers|@/store/handlers/nodeClipboardUtils|'
    + '@/store/handlers/nodeConfigUtils|@/store/handlers/nodeDragHandlers|'
    + '@/store/handlers/nodeDragUtils|@/store/handlers/nodeResizeHandlers|@/store/handlers/nodeUtils',
  menubar: '@/activities/menubar|@/components/Layout/MenuBar',
  monitoring: '@/activities/monitoring|@/components/Monitoring',
  layout: '@/activities/layout|@/components/Layout',
  config: '@/activities/config|@/components/Config',
  ui: '@/activities/ui|@/components/UI|@/components/Log|@/components/Settings',
  iam: '@/components/IAM|@/components/Role|@/lib/rbacNodeHelpers|@/lib/identityUtils|@/store/ui/uiIamSlice',
  modals: '@/activities/modals|@/components/Modals',
  simulation: '@/lib/simulation|@/lib/simulationTypes|@/lib/simulationPvc|@/lib/simulationReachability|'
    + '@/lib/simulationRecovery|@/lib/simulationRuntimeState|@/lib/simulationTraffic|@/lib/domainSimulationEngine',
  manifest: '@/lib/manifestGenerator|@/lib/manifest/',
  canvas: '@/lib/autoLayout|@/lib/layoutGeometry|@/lib/kubechart|@/store/slices/createFlowSlice|'
    + '@/store/deploymentYogaLayout|@/store/helpers',
  logging: '@/lib/logger|@/store/slices/createLogSlice|@/store/handlers/logThrottle|@/store/ui/simulationLogs',
};

const SKIP_DIRS = new Set(['node_modules', 'wailsjs', 'bindings', 'features', '.git', 'dist']);

const listSourceFiles = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue;
      out.push(...listSourceFiles(full));
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
};

/** Legacy on-disk locations that must be gone (folders or `@/`-relative module paths). */
const LEGACY_LOCATIONS: Record<string, string[]> = {
  simulation: [
    'lib/simulation.ts',
    'lib/simulationTypes.ts',
    'lib/simulationPvc.ts',
    'lib/simulationReachability.ts',
    'lib/simulationRecovery.ts',
    'lib/simulationRuntimeState.ts',
    'lib/simulationTraffic.ts',
    'lib/domainSimulationEngine.ts',
  ],
  manifest: ['lib/manifestGenerator.ts', 'lib/manifest'],
  canvas: [
    'lib/autoLayout.ts',
    'lib/layoutGeometry.ts',
    'lib/kubechart.ts',
    'store/slices/createFlowSlice.ts',
    'store/deploymentYogaLayout.ts',
    'store/helpers.ts',
  ],
  logging: [
    'lib/logger.ts',
    'store/slices/createLogSlice.ts',
    'store/handlers/logThrottle.ts',
    'store/ui/simulationLogs.ts',
  ],
  workload: [
    'lib/hpaConfig.ts',
    'lib/hpaItems.ts',
    'lib/vpaItems.ts',
    'lib/vpaRecommendation.ts',
    'lib/vpaSimulation.ts',
    'lib/vpaHistoryStorage.ts',
    'lib/resourceLimitHelpers.ts',
    'lib/resourceLimitItems.ts',
  ],
  iam: [
    'lib/rbacNodeHelpers.ts',
    'lib/identityUtils.ts',
    'store/ui/uiIamSlice.ts',
  ],
  nodes: [
    'store/handlers/nodeActions.ts',
    'store/handlers/nodeClipboardHandlers.ts',
    'store/handlers/nodeClipboardUtils.ts',
    'store/handlers/nodeConfigUtils.ts',
    'store/handlers/nodeDragHandlers.ts',
    'store/handlers/nodeDragUtils.ts',
    'store/handlers/nodeResizeHandlers.ts',
    'store/handlers/nodeUtils.ts',
  ],
};

const isGone = (location: string): boolean => !existsSync(join(SRC, `${location}.ts`)) && !existsSync(join(SRC, location));

describe('architecture guard: migrated features', () => {
  it('does not import migrated features through their legacy paths', () => {
    const offenders: string[] = [];

    for (const feature of MIGRATED_FEATURES) {
      const pattern = new RegExp(`from '(${LEGACY_PATHS[feature]})`, 'g');
      for (const file of listSourceFiles(SRC)) {
        const rel = relative(SRC, file).replaceAll('\\', '/');
        const content = readFileSync(file, 'utf8');
        pattern.lastIndex = 0;
        if (pattern.test(content)) offenders.push(rel);
      }
    }

    expect(offenders, `Import via @/features/<name> instead of legacy paths:\n${offenders.join('\n')}`)
      .toEqual([]);
  });

  it('has removed the legacy directories entirely (no leftover 1-line shims)', () => {
    for (const feature of MIGRATED_FEATURES) {
      const legacyDirs = [`activities/${feature}`, `components/${capitalize(feature)}`];
      for (const dir of legacyDirs) {
        expect(existsSync(join(SRC, dir)), `Legacy directory should be deleted: src/${dir}`).toBe(false);
      }
      for (const location of LEGACY_LOCATIONS[feature] ?? []) {
        expect(isGone(location), `Legacy module should be deleted: src/${location}`).toBe(true);
      }
    }
  });

  it('keeps a public barrel for every migrated feature', () => {
    for (const feature of MIGRATED_FEATURES) {
      const barrel = join(SRC, 'features', feature, 'index.ts');
      expect(statSync(barrel).isFile()).toBe(true);
    }
  });

  it('does not import the same module twice in one file (e.g. App.tsx)', () => {
    const offenders: string[] = [];

    for (const file of listSourceFiles(SRC)) {
      const rel = relative(SRC, file).replaceAll('\\', '/');
      const content = readFileSync(file, 'utf8');
      // Only count import statements; `export ... from` re-exports are fine to repeat.
      const imports = [...content.matchAll(/^\s*import\b[\s\S]*?\bfrom\s+'([^']+)'/gm)].map((m) => m[1]);
      const seen = new Set<string>();
      const dupes = new Set<string>();
      for (const spec of imports) {
        if (seen.has(spec)) dupes.add(spec);
        seen.add(spec);
      }
      if (dupes.size > 0) offenders.push(`${rel} -> ${[...dupes].join(', ')}`);
    }

    expect(offenders, `Merge duplicated imports:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('does not import a feature barrel from inside the same feature', () => {
    const offenders: string[] = [];
    const localBarrelPattern = /^(?:\.\/|(?:\.\.\/)+)(?:index)?$/;

    for (const feature of MIGRATED_FEATURES) {
      const featureDir = join(SRC, 'features', feature);
      for (const file of listSourceFiles(featureDir)) {
        const rel = relative(SRC, file).replaceAll('\\', '/');
        const content = readFileSync(file, 'utf8');
        const specifiers = [...content.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
        const bad = specifiers.filter(
          (spec) => spec === `@/features/${feature}` || localBarrelPattern.test(spec)
        );
        if (bad.length > 0) offenders.push(`${rel} -> ${bad.join(', ')}`);
      }
    }

    expect(offenders, `Import leaf modules instead of the feature barrel:\n${offenders.join('\n')}`)
      .toEqual([]);
  });

  it('has removed the terminal split-module facades and their imports', () => {
    const facades = [
      'terminalAutocomplete',
      'terminalCommands',
      'terminalHandlers',
      'terminalLogUtils',
      'terminalConfigCommands',
    ];
    const facadePattern = new RegExp(
      `(?:^|/)(?:${facades.join('|')})(?:/|$)`
    );

    for (const facade of facades) {
      const fullPath = join(SRC, 'features', 'terminal', `${facade}.ts`);
      expect(existsSync(fullPath), `Removed terminal facade still exists: ${facade}.ts`).toBe(false);
    }

    const offenders: string[] = [];
    const files = [
      ...listSourceFiles(SRC),
      ...listSourceFiles(join(SRC, 'features', 'terminal')),
      ...listSourceFiles(TEST),
    ];

    for (const file of files) {
      const rel = relative(SRC, file).replaceAll('\\', '/');
      const content = readFileSync(file, 'utf8');
      const specifiers = [...content.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      const bad = specifiers.filter((spec) => facadePattern.test(spec));
      if (bad.length > 0) offenders.push(`${rel} -> ${bad.join(', ')}`);
    }

    expect(offenders, `Import leaf modules instead of removed terminal facades:\n${offenders.join('\n')}`)
      .toEqual([]);
  });
});
