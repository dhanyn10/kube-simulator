import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const capitalize = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

/**
 * Architecture guard for the screaming-architecture layout.
 *
 * All product features live in `src/features/<name>/` and expose a public
 * barrel (`index.ts`) for root files and `src/hooks` only. Feature tests mirror
 * the source layout under `test/features/<name>/`.
 *
 * These tests fail if legacy paths, cross-feature barrels/relative imports,
 * dependency cycles, or misplaced test files reappear.
 */

const SRC = join(__dirname, '../../src');
const TEST = join(__dirname, '../../test');
const FEATURES_DIR = join(SRC, 'features');

/** Features that have been migrated and must be imported via `@/features/<name>`. */
const MIGRATED_FEATURES = [
  'terminal', 'edges', 'workload', 'nodes', 'menubar', 'monitoring', 'layout', 'config', 'ui', 'iam', 'modals',
  'simulation', 'manifest', 'canvas', 'logging', 'scenarios',
] as const;

const LEGACY_PATHS: Record<string, string> = {
  terminal: '@/activities/terminal|@/components/Terminal|@/lib/liveCommands|@/store/handlers/liveCommandPort',
  edges: '@/activities/edges|@/components/Edges',
  workload: '@/activities/workload|@/components/Workload|@/lib/hpaConfig|@/lib/hpaItems|@/lib/vpaItems|'
    + '@/lib/vpaRecommendation|@/lib/vpaSimulation|@/lib/vpaHistoryStorage|'
    + '@/lib/resourceLimitHelpers|@/lib/resourceLimitItems|@/lib/attachedResources|'
    + '@/lib/namespaceUtils',
  nodes: '@/activities/nodes|@/components/Nodes|@/store/handlers/nodeActions|'
    + '@/store/handlers/nodeClipboardHandlers|@/store/handlers/nodeClipboardUtils|'
    + '@/store/handlers/nodeConfigUtils|@/store/handlers/nodeDragHandlers|'
    + '@/store/handlers/nodeDragUtils|@/store/handlers/nodeResizeHandlers|@/store/handlers/nodeUtils|'
    + '@/lib/nodeLookup|@/store/handlers/canvasAlignmentHelpers',
  menubar: '@/activities/menubar|@/components/Layout/MenuBar|@/lib/tour',
  monitoring: '@/activities/monitoring|@/components/Monitoring',
  layout: '@/activities/layout|@/components/Layout|@/lib/projectMapping',
  config: '@/activities/config|@/components/Config|@/lib/ingressPaths|@/lib/localAccess|'
    + '@/store/handlers/ingressEdgeYaml',
  ui: '@/activities/ui|@/components/UI|@/components/Log|@/components/Settings|'
    + '@/lib/colors|@/lib/icons/ArrowsFromAxisIcons',
  iam: '@/components/IAM|@/components/Role|@/lib/rbacNodeHelpers|@/lib/identityUtils|@/store/ui/uiIamSlice',
  modals: '@/activities/modals|@/components/Modals',
  simulation: '@/lib/simulation|@/lib/simulationTypes|@/lib/simulationPvc|@/lib/simulationReachability|'
    + '@/lib/simulationRecovery|@/lib/simulationRuntimeState|@/lib/simulationTraffic|@/lib/domainSimulationEngine|'
    + '@/lib/pvcAnalysis|@/lib/workerNodeHelpers|'
    + '@/store/slices/simulationManager|@/store/ui/simulationRuntime|@/store/ui/simulationTick|'
    + '@/store/ui/simulationTiming',
  manifest: '@/lib/manifestGenerator|@/lib/manifest/',
  canvas: '@/lib/autoLayout|@/lib/layoutGeometry|@/lib/kubechart|@/store/slices/createFlowSlice|'
    + '@/store/deploymentYogaLayout|@/store/helpers|@/lib/podReplicaHelpers|@/lib/podSizing|'
    + '@/lib/quickConnectHelpers|@/lib/secretNodeHelpers|@/store/layoutHelpers',
  logging: '@/lib/logger|@/store/slices/createLogSlice|@/store/handlers/logThrottle|@/store/ui/simulationLogs',
  scenarios: '@/scenarios',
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
    'lib/pvcAnalysis.ts',
    'lib/workerNodeHelpers.ts',
    'store/slices/simulationManager.ts',
    'store/ui/simulationRuntime.ts',
    'store/ui/simulationTick.ts',
    'store/ui/simulationTiming.ts',
  ],
  manifest: ['lib/manifestGenerator.ts', 'lib/manifest'],
  canvas: [
    'lib/autoLayout.ts',
    'lib/layoutGeometry.ts',
    'lib/kubechart.ts',
    'store/slices/createFlowSlice.ts',
    'store/deploymentYogaLayout.ts',
    'store/helpers.ts',
    'lib/podReplicaHelpers.ts',
    'lib/podSizing.ts',
    'lib/quickConnectHelpers.ts',
    'lib/secretNodeHelpers.ts',
    'store/layoutHelpers.ts',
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
    'lib/attachedResources.ts',
    'lib/namespaceUtils.ts',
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
    'lib/nodeLookup.ts',
    'store/handlers/canvasAlignmentHelpers.ts',
  ],
  ui: [
    'lib/colors.ts',
    'lib/icons/ArrowsFromAxisIcons.tsx',
  ],
  config: [
    'lib/ingressPaths.ts',
    'lib/localAccess.ts',
    'store/handlers/ingressEdgeYaml.ts',
  ],
  layout: ['lib/projectMapping.ts'],
  menubar: ['lib/tour.ts'],
  terminal: [
    'lib/liveCommands.ts',
    'store/handlers/liveCommandPort.ts',
  ],
  scenarios: ['scenarios'],
};

const isGone = (location: string): boolean => !existsSync(join(SRC, `${location}.ts`)) && !existsSync(join(SRC, location));

const FEATURE_SET = new Set<string>(MIGRATED_FEATURES);

const extractSpecifiers = (content: string): string[] =>
  [...content.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);

const featureOfFile = (file: string): string | null => {
  const rel = relative(FEATURES_DIR, file).replaceAll('\\', '/');
  if (rel.startsWith('..')) return null;
  return rel.split('/')[0] || null;
};

const featureTargetOf = (specifier: string, fromFile: string): string | null => {
  if (specifier.startsWith('@/features/')) {
    return specifier.slice('@/features/'.length).split('/')[0] || null;
  }
  if (specifier.startsWith('.')) {
    return featureOfFile(join(dirname(fromFile), specifier));
  }
  return null;
};

const collectFeatureEdges = (): Map<string, Set<string>> => {
  const edges = new Map<string, Set<string>>();
  for (const feature of MIGRATED_FEATURES) {
    for (const file of listSourceFiles(join(FEATURES_DIR, feature))) {
      const content = readFileSync(file, 'utf8');
      for (const specifier of extractSpecifiers(content)) {
        const target = featureTargetOf(specifier, file);
        if (!target || target === feature || !FEATURE_SET.has(target)) continue;
        if (!edges.has(feature)) edges.set(feature, new Set());
        edges.get(feature)!.add(target);
      }
    }
  }
  return edges;
};

const findCycles = (edges: Map<string, Set<string>>): string[] => {
  const state = new Map<string, number>();
  const stack: string[] = [];
  const cycles: string[] = [];

  const visit = (node: string): void => {
    state.set(node, 1);
    stack.push(node);
    for (const next of edges.get(node) ?? []) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 0) visit(next);
      else if (nextState === 1) {
        const start = stack.indexOf(next);
        cycles.push([...stack.slice(start), next].join(' -> '));
      }
    }
    stack.pop();
    state.set(node, 2);
  };

  for (const node of edges.keys()) {
    if ((state.get(node) ?? 0) === 0) visit(node);
  }
  return cycles;
};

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

  it('has relocated shared lib modules out of lib and blocks their old paths', () => {
    expect(isGone('lib/imageCharacteristics.ts'), 'imageCharacteristics should live in constants/').toBe(true);
    expect(isGone('lib/mocks.ts'), 'mocks should live in gateway/').toBe(true);

    const legacyPattern = /from '(?:@\/lib\/(?:imageCharacteristics|mocks)|\.\.?\/lib\/mocks(?:\.ts)?)'/;
    const offenders: string[] = [];
    for (const file of listSourceFiles(SRC)) {
      const rel = relative(SRC, file).replaceAll('\\', '/');
      if (legacyPattern.test(readFileSync(file, 'utf8'))) offenders.push(rel);
    }
    expect(offenders, `Import relocated lib modules from their new home:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('has relocated modals domain helpers and primitives to their owning features', () => {
    const relocated: Record<string, string> = {
      'features/modals/yamlManifestModel.ts': 'manifest',
      'features/modals/yamlReadinessPolicy.ts': 'manifest',
      'features/modals/yamlReadinessWarnings.ts': 'manifest',
      'features/modals/yamlRunbookBuilder.ts': 'manifest',
      'features/modals/yamlRunbookCleanupSteps.ts': 'manifest',
      'features/modals/yamlRunbookLocalSteps.ts': 'manifest',
      'features/modals/yamlRunbookModel.ts': 'manifest',
      'features/modals/yamlRunbookPrerequisiteSteps.ts': 'manifest',
      'features/modals/yamlSearchHelpers.ts': 'manifest',
      'features/modals/YamlModal.tsx': 'manifest',
      'features/modals/YamlRunbook.tsx': 'manifest',
      'features/modals/YamlManifestSidebar.tsx': 'manifest',
      'features/modals/YamlModalStepper.tsx': 'manifest',
      'features/modals/YamlModalFooter.tsx': 'manifest',
      'features/modals/YamlSearchBar.tsx': 'manifest',
      'features/modals/KubeIAMModal.tsx': 'iam',
      'features/modals/RoleModal.tsx': 'iam',
      'features/modals/Modal.tsx': 'ui',
      'features/modals/SettingsModalShell.tsx': 'ui',
      'features/modals/attachedResourceOverviewHelpers.ts': 'workload',
      'features/modals/attachedResourceListHelpers.ts': 'workload',
      'features/modals/ProfileModalParts.tsx': 'workload',
      'features/modals/RecordedProfileList.tsx': 'workload',
    };

    for (const [oldPath, feature] of Object.entries(relocated)) {
      const fileName = oldPath.split('/').pop()!;
      expect(isGone(oldPath), `${oldPath} should live in ${feature}/`).toBe(true);
      expect(
        existsSync(join(SRC, 'features', feature, fileName)),
        `${feature}/${fileName} should exist`
      ).toBe(true);
    }

    expect(
      existsSync(join(SRC, 'domain/k8s/podReplicaGroupHelpers.ts')),
      'domain/k8s/podReplicaGroupHelpers.ts should own pod replica naming/grouping'
    ).toBe(true);

    const movedNames = Object.keys(relocated).map((oldPath) =>
      oldPath.split('/').pop()!.replace(/\.tsx?$/, '')
    );
    const legacyPattern = new RegExp(`from ['"]@/features/modals/(?:${movedNames.join('|')})['"]`);
    const offenders: string[] = [];
    for (const file of [...listSourceFiles(SRC), ...listSourceFiles(TEST)]) {
      const rel = relative(SRC, file).replaceAll('\\', '/');
      if (legacyPattern.test(readFileSync(file, 'utf8'))) offenders.push(rel);
    }
    expect(offenders, `Import relocated modals modules from their new home:\n${offenders.join('\n')}`)
      .toEqual([]);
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

  it('does not re-export foreign modules from feature barrels', () => {
    const offenders: string[] = [];

    for (const feature of MIGRATED_FEATURES) {
      const barrel = join(FEATURES_DIR, feature, 'index.ts');
      const content = readFileSync(barrel, 'utf8');
      for (const specifier of extractSpecifiers(content)) {
        if (!specifier.startsWith('./')) offenders.push(`${feature}/index.ts -> ${specifier}`);
      }
    }

    expect(offenders, `Feature barrels must only re-export their own modules:\n${offenders.join('\n')}`)
      .toEqual([]);
  });

  it('imports cross-feature modules through leaf paths instead of feature barrels', () => {
    const offenders: string[] = [];

    for (const feature of MIGRATED_FEATURES) {
      for (const file of listSourceFiles(join(FEATURES_DIR, feature))) {
        const rel = relative(SRC, file).replaceAll('\\', '/');
        const content = readFileSync(file, 'utf8');
        for (const specifier of extractSpecifiers(content)) {
          const target = featureTargetOf(specifier, file);
          if (!target || target === feature || !FEATURE_SET.has(target)) continue;
          if (specifier === `@/features/${target}` || specifier.startsWith('.')) {
            offenders.push(`${rel} -> ${specifier}`);
          }
        }
      }
    }

    expect(offenders, `Import leaf modules across features:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('has no circular dependencies between features', () => {
    const cycles = findCycles(collectFeatureEdges());
    expect(cycles, `Break feature dependency cycles:\n${cycles.join('\n')}`).toEqual([]);
  });

  it('imports feature barrels only from root files and hooks', () => {
    const offenders: string[] = [];
    const barrelPattern = /from\s+['"]@\/features\/([a-z0-9-]+)['"]/g;

    for (const file of listSourceFiles(SRC)) {
      const rel = relative(SRC, file).replaceAll('\\', '/');
      if (rel.startsWith('features/')) continue;

      const isRootFile = !rel.includes('/');
      if (isRootFile || rel.split('/')[0] === 'hooks') continue;

      const content = readFileSync(file, 'utf8');
      barrelPattern.lastIndex = 0;
      let match = barrelPattern.exec(content);
      while (match) {
        offenders.push(`${rel} -> @/features/${match[1]}`);
        match = barrelPattern.exec(content);
      }
    }

    expect(offenders, `Import feature leaf modules instead of barrels:\n${offenders.join('\n')}`).toEqual([]);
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

  it('keeps shared cross-feature helpers in the platform layers', () => {
    const relocated: Record<string, string> = {
      'features/workload/podReplicaGroupHelpers.ts': 'domain/k8s/podReplicaGroupHelpers.ts',
      'features/workload/namespaceUtils.ts': 'domain/k8s/namespaceUtils.ts',
      'features/workload/attachedResources.ts': 'domain/k8s/attachedResources.ts',
      'features/workload/hpaConfig.ts': 'domain/k8s/hpaConfig.ts',
      'features/workload/hpaItems.ts': 'domain/k8s/hpaItems.ts',
      'features/workload/vpaItems.ts': 'domain/k8s/vpaItems.ts',
      'features/workload/vpaRecommendation.ts': 'domain/k8s/vpaRecommendation.ts',
      'features/workload/vpaSimulation.ts': 'domain/k8s/vpaSimulation.ts',
      'features/workload/vpaHistoryStorage.ts': 'domain/k8s/vpaHistoryStorage.ts',
      'features/workload/resourceLimitItems.ts': 'domain/k8s/resourceLimitItems.ts',
      'features/workload/resourceLimitHelpers.ts': 'domain/k8s/resourceLimitHelpers.ts',
      'features/simulation/workerNodeHelpers.ts': 'domain/k8s/workerNodeHelpers.ts',
      'features/simulation/simulationRuntimeState.ts': 'domain/k8s/simulationRuntimeState.ts',
      'features/simulation/pvcAnalysis.ts': 'domain/k8s/pvcAnalysis.ts',
      'features/simulation/serviceSelectorResolver.ts': 'lib/serviceSelectorResolver.ts',
      'features/ui/formTypes.ts': 'types/formTypes.ts',
      'features/ui/autocompleteUtils.ts': 'lib/autocompleteUtils.ts',
      'features/ui/contextMenuUtils.ts': 'hooks/contextMenuUtils.ts',
      'features/ui/canvasControls.ts': 'constants/canvasControls.ts',
    };

    for (const [oldPath, newPath] of Object.entries(relocated)) {
      expect(isGone(oldPath), `${oldPath} should live in ${newPath}`).toBe(true);
      expect(existsSync(join(SRC, newPath)), `${newPath} should exist`).toBe(true);
    }

    const stalePattern = /from ['"]@\/features\/(?:workload\/(?:podReplicaGroupHelpers|namespaceUtils|attachedResources|hpaConfig|hpaItems|vpaItems|vpaRecommendation|vpaSimulation|vpaHistoryStorage|resourceLimitItems|resourceLimitHelpers)|simulation\/(?:workerNodeHelpers|simulationRuntimeState|pvcAnalysis|serviceSelectorResolver)|ui\/(?:formTypes|autocompleteUtils|contextMenuUtils|canvasControls))['"]/;
    const offenders: string[] = [];
    for (const file of [...listSourceFiles(SRC), ...listSourceFiles(TEST)]) {
      if (stalePattern.test(readFileSync(file, 'utf8'))) {
        offenders.push(relative(SRC, file).replaceAll('\\', '/'));
      }
    }
    expect(offenders, `Import shared platform helpers from their new platform path:\n${offenders.join('\n')}`)
      .toEqual([]);
  });

  it('mirrors feature tests under test/features and has removed legacy test directories', () => {
    expect(existsSync(join(TEST, 'activities')), 'Legacy test/activities directory should be removed').toBe(false);
    expect(existsSync(join(TEST, 'components')), 'Legacy test/components directory should be removed').toBe(false);

    const featuresTestRoot = join(TEST, 'features');
    const testFeatureDirs = readdirSync(featuresTestRoot).filter((entry) =>
      statSync(join(featuresTestRoot, entry)).isDirectory()
    );

    for (const dir of testFeatureDirs) {
      expect(FEATURE_SET.has(dir), `test/features/${dir} must map to a migrated feature`).toBe(true);
      expect(
        existsSync(join(SRC, 'features', dir)),
        `src/features/${dir} must exist for test/features/${dir}`
      ).toBe(true);
    }

    for (const feature of MIGRATED_FEATURES) {
      expect(
        testFeatureDirs.includes(feature),
        `Feature "${feature}" must have tests under test/features/${feature}`
      ).toBe(true);
    }
  });
});
