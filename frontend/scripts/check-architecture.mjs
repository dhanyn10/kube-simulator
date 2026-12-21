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
 *   store                        (application state; must not know about UI features)
 *        ^
 *        |
 *   activities                   (feature hooks; must not know about UI components)
 *        ^
 *        |
 *   components                   (presentation)
 *
 * Run with `pnpm arch:check`. Exits non-zero when a forbidden import is found.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = resolve(SCRIPT_DIR, '..', 'src');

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
  'activities',
  'components',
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
    forbidden: ['store', 'activities', 'components', 'gateway', 'storage'],
    reason: 'lib must not depend on state, features, UI or infrastructure adapters',
  },
  {
    from: 'gateway',
    forbidden: ['store', 'activities', 'components', 'domain', 'storage'],
    reason: 'gateway is an infrastructure adapter and must stay below state/features',
  },
  {
    from: 'storage',
    forbidden: ['store', 'activities', 'components', 'domain'],
    reason: 'storage is an infrastructure adapter and must stay below state/features',
  },
  {
    from: 'store',
    forbidden: ['activities', 'components'],
    reason: 'store must not import feature hooks or UI components (use a port instead)',
  },
  {
    from: 'activities',
    forbidden: ['components'],
    reason: 'feature hooks must not import UI components (extract shared types/helpers)',
  },
  {
    from: 'constants',
    forbidden: ['store', 'activities', 'components', 'gateway', 'domain', 'storage'],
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

  if (rule.allowed) {
    const isAllowedLayer = rule.allowed.includes(toLayer);
    const isAllowedModule = (rule.allowedModules ?? []).some((module) =>
      specifier === module || specifier.startsWith(`${module}/`)
    );
    if (isAllowedLayer || isAllowedModule) return null;
    return rule.reason;
  }

  return (rule.forbidden ?? []).includes(toLayer) ? rule.reason : null;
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

    const lineIndex = lines.findIndex((line) => line.includes(`'${specifier}'`) || line.includes(`"${specifier}"`));

    violations.push({
      file: toPosix(relative(SRC_DIR, file)),
      line: lineIndex >= 0 ? lineIndex + 1 : 0,
      specifier,
      message: `${fromLayer} -> ${toLayer} is forbidden: ${reason}`,
    });
  }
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
