# Frontend Architecture

The frontend follows a feature-based ("screaming") architecture. Product code
lives under `src/features/<name>/`; shared platform code stays at the top level
of `src/`.

## Layers

```
types / constants / domain        core (no outward dependencies)
        ^        ^
        |        |
lib / gateway / storage           infrastructure
        ^
        |
store                             application state / slice composition root
        ^
        |
features/<name>                   product features
        ^
        |
hooks / App.tsx / main.tsx        root + cross-window hooks (barrel consumers)
```

| Layer | Location | Notes |
| --- | --- | --- |
| Domain rules | `src/domain/` | Must stay free of infrastructure/state/UI; only allowed feature import is `@/features/logging/logger`. Owns shared K8s helpers: `k8s/podReplicaGroupHelpers`, `k8s/namespaceUtils`, `k8s/attachedResources`, `k8s/workerNodeHelpers`, `k8s/simulationRuntimeState`, `k8s/pvcAnalysis`, `k8s/hpaConfig`, `k8s/hpaItems`, `k8s/vpaItems`, `k8s/vpaRecommendation`, `k8s/vpaSimulation`, `k8s/vpaHistoryStorage`, `k8s/resourceLimitItems`, `k8s/resourceLimitHelpers`. |
| Constants | `src/constants/` | Leaf module; no imports from other layers. Owns `canvasControls` definitions. |
| Shared helpers | `src/lib/` | Must not depend on store, features, gateway or storage. Owns `autocompleteUtils` and `serviceSelectorResolver`. |
| Infrastructure | `src/gateway/`, `src/storage/` | Wails/Mock adapters and persistence; only allowed feature imports are `@/features/logging/logger` and (for gateway) `@/features/manifest/assemble`. |
| Application state | `src/store/` | Composition root for slices; may import feature leaf modules, never feature barrels. |
| Product features | `src/features/<name>/` | Feature UI, hooks, helpers and feature-local state. |
| Root / hooks | `src/App.tsx`, `src/main.tsx`, `src/hooks/` | The only consumers of feature barrels (`@/features/<name>`). `src/hooks/` owns `contextMenuUtils`. |
| Shared types | `src/types/` | Topic files re-exported by `src/types.ts`; `src/types/formTypes.ts` holds `ComponentOption` / `KeyValueItem` / `FilterLevel`. |

## Features

All product features are migrated and live in `src/features/<name>/`:

`terminal`, `edges`, `workload`, `nodes`, `menubar`, `monitoring`, `layout`,
`config`, `ui`, `iam`, `modals`, `simulation`, `manifest`, `canvas`, `logging`,
`scenarios`.

### Feature boundaries

- **Barrels**: `src/features/<name>/index.ts` is the public API for root files
  (`src/*.tsx?`) and `src/hooks/` only. Any other consumer imports a leaf module
  (`@/features/<name>/<module>`). Each barrel re-exports only the symbols that
  are actually consumed through the barrel; all other symbols are imported from
  leaf modules directly. Feature modules only export symbols that are consumed
  somewhere in `src/` or `test/` (internal-only helpers stay module-private).
- **Cross-feature imports** use leaf modules only — never another feature's
  barrel and never a relative path across features.
- **Feature barrels** only re-export modules owned by that feature (`./...`).
- **Dependency cycles** between features are forbidden.
- Inside a feature, helpers are split into cohesive sibling modules; the
  original module stays as the public entrypoint (see the E4 table in
  `AGENTS.md`).

## State ownership

`src/store/` composes slices that are implemented in features (for example
`createFlowSlice` from `canvas`, `createLogSlice` from `logging`, or
`uiIamSlice` from `iam`). The store imports those feature leaf modules as a
composition root; features may read state and dispatch actions through
`@/store`.

## Tests

- Feature tests mirror the source layout: `test/features/<name>/`.
- Platform tests stay under `test/hooks/`, `test/store/`, `test/lib/`,
  `test/domain/`, `test/gateway/`, `test/storage/`, `test/constants/`,
  `test/integration/` and `test/architecture/`.
- Legacy `test/activities/` and `test/components/` directories are gone.

## Code splitting

- `vite.config.ts` splits `node_modules` into cache-friendly vendor chunks
  (`vendor-react`, `vendor-flow`, `vendor-motion`, `vendor-icons`,
  `vendor-graph-yaml`, `vendor-yoga`, `vendor-ui`, `vendor-style`, `vendor`).
- Cold UI is loaded on demand via `React.lazy` + `Suspense` (and only mounted
  when open): Yaml / Scenario / About / Settings / Save / FileBackstage modals,
  store-driven modals (KubeIAM, WorkerBudget, Log, TerminalCommandTree,
  AttachedResourceOverview, ResourceManager), the detached-window view, and the
  Shepherd tour (`import('./tour')`).
- Modals that are already rendered statically through `NodeConfig` settings
  sections stay static to avoid mixed static/dynamic import warnings.

## Guards

| Guard | Command / location | Enforces |
| --- | --- | --- |
| Layer boundary check | `pnpm arch:check` (`scripts/check-architecture.mjs`) | Layer import direction, feature boundaries, barrel consumers, dependency cycles. |
| Architecture tests | `pnpm test` (`test/architecture/featureBoundaries.test.ts`) | Legacy path removal, feature barrels/leaves, cycle-free graph, barrel consumers, test layout mirroring. |

Run both after moving or adding modules across features or layers.
