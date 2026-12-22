#!/usr/bin/env node
/**
 * Layer-boundary guard for the frontend source tree.
 *
 * Enforces the dependency direction documented in `docs/ARCHITECTURE.md`:
 *
 *   types / constants / domain   (core, no outward deps)
 *        ^        ^
 *        |        |
 *   lib / gateway / storage      (infrastructure)
 *        ^
 *        |
 *   store                        (application state / composition root for slices)
 *        ^
 *        |
 *   features/<name>              (product features; leaf imports across features)
 *        ^
 *        |
 *   hooks / App.tsx              (root + cross-window hooks; the only barrel consumers)
 *
 * Feature barrels (`@/features/<name>`) are public API for root files and
 * `src/hooks` only; every other consumer must import a leaf module
 * (`@/features/<name>/<module>`).
 *
 * Run with `pnpm arch:check`. Exits non-zero when a forbidden import is found.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = resolve(SCRIPT_DIR, '..', 'src');
const FEATURES_DIR = resolve(SRC_DIR, 'features');

const SOURCE_EXTENSIONS = ['.ts', '.tsx'];
const IGNORED_DIRS = new Set(['node_modules', 'dist', 'wailsjs']);

/** Layers that own a top-level directory inside `src/`. */
const LAYERS = new Set([
  'domain',
  'constants',
  'lib',
  'gateway',
  'storage',
  'store',
  'features',
  'hooks',
  'scenarios',
]);

/**
 * Forbidden `from` -> `to` layer edges.
 * `*` matches any layer.
 */
const RULES = [
  {
    from: 'domain',
    allowed: ['domain', 'constants', 'types'],
    allowedModules: ['@/features/logging/logger'],
    reason: 'domain must stay free of infrastructure, state and UI code',
  },
  {
    from: 'lib',
    forbidden: ['store', 'features', 'gateway', 'storage'],
    reason: 'lib must not depend on state, features, UI or infrastructure adapters',
  },
  {
    from: 'gateway',
    forbidden: ['store', 'domain', 'storage', 'features'],
    allowedModules: ['@/features/logging/logger', '@/features/manifest/assemble'],
    reason: 'gateway is an infrastructure adapter and must stay below state/features',
  },
  {
    from: 'storage',
    forbidden: ['store', 'domain', 'features'],
    allowedModules: ['@/features/logging/logger'],
    reason: 'storage is an infrastructure adapter and must stay below state/features',
  },
  {
    from: 'features',
    allowed: ['features', 'store', 'lib', 'domain', 'constants', 'gateway', 'storage', 'hooks', 'scenarios'],
    reason: 'features may only depend on shared platform layers and other features',
  },
  {
    from: 'constants',
    forbidden: ['store', 'features', 'gateway', 'domain', 'storage', 'hooks'],
    reason: 'constants must stay a leaf module',
  },
];

const IMPORT_PATTERN = /(?:^|\n)\s*(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g;
const SIDE_EFFECT_IMPORT_PATTERN = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

const toPosix = (value) => value.split(sep).join('/');

/** Recursively collects every source file under `src/`. */
const collectSourceFiles = (dir) => {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;

    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
      continue;
    }
    if (SOURCE_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }

  return files;
};

/** Returns the owning layer for an absolute path inside `src/`, or null for root files. */
const layerOfPath = (absolutePath) => {
  const rel = toPosix(relative(SRC_DIR, absolutePath));
  const [first] = rel.split('/');
  return LAYERS.has(first) ? first : null;
};

/** Resolves an import specifier to the layer it targets, or null when not layer-bound. */
const resolveTargetLayer = (specifier, fromFile) => {
  if (specifier.startsWith('@/')) {
    const [first] = specifier.slice(2).split('/');
    return LAYERS.has(first) ? first : null;
  }

  if (specifier.startsWith('.')) {
    const resolved = resolve(dirname(fromFile), specifier);
    return layerOfPath(resolved);
  }

  return null;
};

/** Extracts every import/export specifier in a file. */
const extractSpecifiers = (content) => {
  const specifiers = new Set();
  for (const pattern of [IMPORT_PATTERN, SIDE_EFFECT_IMPORT_PATTERN]) {
    pattern.lastIndex = 0;
    let match = pattern.exec(content);
    while (match) {
      specifiers.add(match[1]);
      match = pattern.exec(content);
    }
  }
  return [...specifiers];
};

/** Returns a human-readable violation message, or null when the edge is allowed. */
const evaluateEdge = (fromLayer, toLayer, specifier) => {
  const rule = RULES.find((candidate) => candidate.from === fromLayer);
  if (!rule) return null;

  const isAllowedModule = (rule.allowedModules ?? []).some((module) =>
    specifier === module || specifier.startsWith(`${module}/`)
  );

  if (rule.allowed) {
    const isAllowedLayer = rule.allowed.includes(toLayer);
    if (isAllowedLayer || isAllowedModule) return null;
    return rule.reason;
  }

  if (!(rule.forbidden ?? []).includes(toLayer)) return null;
  return isAllowedModule ? null : rule.reason;
};

/** Returns the owning feature for an absolute path inside `src/features/`. */
const featureOfPath = (absolutePath) => {
  const rel = toPosix(relative(FEATURES_DIR, absolutePath));
  if (rel.startsWith('..')) return null;
  const [owner] = rel.split('/');
  return owner || null;
};

/** True for `src/features/<feature>/index.ts` barrels. */
const isFeatureBarrel = (absolutePath) => {
  const rel = toPosix(relative(FEATURES_DIR, absolutePath));
  const parts = rel.split('/');
  return parts.length === 2 && parts[1] === 'index.ts';
};

/** Resolves an import specifier to the feature it targets, or null when it is not feature-bound. */
const resolveFeatureTarget = (specifier, fromFile) => {
  if (specifier.startsWith('@/features/')) {
    return specifier.slice('@/features/'.length).split('/')[0] || null;
  }
  if (specifier.startsWith('.')) {
    return featureOfPath(resolve(dirname(fromFile), specifier));
  }
  return null;
};

/** Returns the 1-based line containing a specifier, or 0 when not found. */
const findSpecifierLine = (lines, specifier) => {
  const index = lines.findIndex(
    (line) => line.includes(`'${specifier}'`) || line.includes(`"${specifier}"`)
  );
  return index >= 0 ? index + 1 : 0;
};

const violations = [];

for (const file of collectSourceFiles(SRC_DIR)) {
  const fromLayer = layerOfPath(file);
  if (!fromLayer) continue;

  const content = readFileSync(file, 'utf8');
  const lines = content.split('\n');

  for (const specifier of extractSpecifiers(content)) {
    const toLayer = resolveTargetLayer(specifier, file);
    if (!toLayer || toLayer === fromLayer) continue;

    const reason = evaluateEdge(fromLayer, toLayer, specifier);
    if (!reason) continue;

    violations.push({
      file: toPosix(relative(SRC_DIR, file)),
      line: findSpecifierLine(lines, specifier),
      specifier,
      message: `${fromLayer} -> ${toLayer} is forbidden: ${reason}`,
    });
  }
}

/** Collects feature-boundary violations and cross-feature edges. */
const checkFeatureBoundaries = () => {
  const featureViolations = [];
  const featureEdges = [];

  for (const file of collectSourceFiles(FEATURES_DIR)) {
    const owner = featureOfPath(file);
    if (!owner) continue;

    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');
    const barrel = isFeatureBarrel(file);

    for (const specifier of extractSpecifiers(content)) {
      const line = findSpecifierLine(lines, specifier);
      const relativeFile = toPosix(relative(SRC_DIR, file));

      if (barrel && !specifier.startsWith('./')) {
        featureViolations.push({
          file: relativeFile,
          line,
          specifier,
          message: 'feature barrels must only re-export modules owned by their feature',
        });
      }

      const target = resolveFeatureTarget(specifier, file);
      if (!target || target === owner) continue;

      if (!barrel && specifier === `@/features/${target}`) {
        featureViolations.push({
          file: relativeFile,
          line,
          specifier,
          message: 'cross-feature imports must target a leaf module instead of a feature barrel',
        });
      }

      if (!barrel && specifier.startsWith('.')) {
        featureViolations.push({
          file: relativeFile,
          line,
          specifier,
          message: 'cross-feature relative imports are forbidden; use @/features/<feature>/<module>',
        });
      }

      featureEdges.push({ from: owner, to: target, file: relativeFile, line, specifier });
    }
  }

  return { featureViolations, featureEdges };
};

/** Finds every directed cycle in the feature dependency graph. */
const findFeatureCycles = (featureEdges) => {
  const graph = new Map();
  for (const edge of featureEdges) {
    if (!graph.has(edge.from)) graph.set(edge.from, []);
    graph.get(edge.from).push(edge);
  }

  const state = new Map();
  const stack = [];
  const cycles = [];

  const visit = (node) => {
    state.set(node, 1);
    stack.push(node);

    for (const edge of graph.get(node) ?? []) {
      const nextState = state.get(edge.to) ?? 0;
      if (nextState === 0) {
        visit(edge.to);
        continue;
      }
      if (nextState === 1) {
        const start = stack.indexOf(edge.to);
        cycles.push({ path: [...stack.slice(start), edge.to], edge });
      }
    }

    stack.pop();
    state.set(node, 2);
  };

  for (const node of graph.keys()) {
    if ((state.get(node) ?? 0) === 0) visit(node);
  }

  return cycles;
};

const FEATURE_BARREL_IMPORT_PATTERN = /^@\/features\/[a-z0-9-]+$/;

/**
 * Feature barrels are public API for root files (`src/*.tsx?`) and `src/hooks`
 * only. Every other layer (store, gateway, storage, domain, lib, constants,
 * scenarios) must import a leaf module instead.
 */
const checkFeatureBarrelConsumers = () => {
  const barrelViolations = [];

  for (const file of collectSourceFiles(SRC_DIR)) {
    const rel = toPosix(relative(SRC_DIR, file));
    if (rel.startsWith('features/')) continue;

    const isRootFile = !rel.includes('/');
    if (isRootFile || layerOfPath(file) === 'hooks') continue;

    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');
    for (const specifier of extractSpecifiers(content)) {
      if (!FEATURE_BARREL_IMPORT_PATTERN.test(specifier)) continue;
      barrelViolations.push({
        file: rel,
        line: findSpecifierLine(lines, specifier),
        specifier,
        message: 'feature barrels are public API for root files and hooks only; import a feature leaf module',
      });
    }
  }

  return barrelViolations;
};

const { featureViolations, featureEdges } = checkFeatureBoundaries();
violations.push(...featureViolations);
violations.push(...checkFeatureBarrelConsumers());

for (const cycle of findFeatureCycles(featureEdges)) {
  violations.push({
    file: cycle.edge.file,
    line: cycle.edge.line,
    specifier: cycle.edge.specifier,
    message: `feature dependency cycle: ${cycle.path.join(' -> ')}`,
  });
}

if (violations.length === 0) {
  console.log('arch:check OK - no forbidden layer imports found.');
  process.exit(0);
}

console.error(`arch:check FAILED - ${violations.length} forbidden import(s):\n`);
for (const violation of violations) {
  console.error(`  ${violation.file}:${violation.line}  ${violation.specifier}`);
  console.error(`    ${violation.message}\n`);
}
process.exit(1);
