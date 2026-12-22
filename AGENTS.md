# AI Agent Guidelines for Kube Simulator

## Code Quality & SonarQube Standards
- **React Component Keys**: Do not use raw Array index in React component `key` props (e.g. `key={index}`). Always use unique string IDs or composite keys (e.g., `key={`part-${part}-${index}`}`) to prevent React rendering bugs and satisfy SonarQube rules.
- **Cognitive Complexity**: All functions, methods, handlers, and React components must observe a maximum Cognitive Complexity limit of 15.
- **SonarQube Compliance**:
  - Do not use redundant empty object spreads.
  - Specify explicit `type` attributes on `<button>` elements (e.g., `type="button"`).
  - Use cryptographically safe random generator `safeRandom()` from `@/lib/utils` instead of `Math.random()`.
  - Use `globalThis` instead of `window` in frontend browser code.
  - Avoid regexes with backtracking risks; use bounded prefixes and `.slice()`.
  - Simplify regular expressions to reduce runtime and avoid super-linear performance due to backtracking. Ensure optional groups with overlapping character sets use explicit delimiters like '=' or non-capturing bounded groups.

## Testing
- Run Vitest tests with `cd frontend && pnpm test`.
- Run Go backend tests with `go test -v ./...`.
- Feature tests live under `test/features/<name>/`, mirroring `src/features/<name>/`.
  Legacy `test/activities/` and `test/components/` directories are removed (E5);
  platform tests stay under `test/hooks`, `test/store`, `test/lib`, etc.

## Architecture Map

The frontend follows a feature-based ("screaming") structure. Look in
`src/features/<name>/` first when a change belongs to a product feature. See
`frontend/docs/ARCHITECTURE.md` for the layer diagram, dependency rules, and
guard commands (`pnpm arch:check` + `test/architecture/featureBoundaries.test.ts`).

### Migrated features
| Feature | Location | Import as |
| --- | --- | --- |
| Terminal / Kube Console | `src/features/terminal/` | `@/features/terminal` |
| Edge rendering + edge behaviour | `src/features/edges/` | `@/features/edges` |
| Workload frameworks, resource profiles, pod replica helpers & item actions | `src/features/workload/` | `@/features/workload` |
| Canvas nodes (behaviour + components) | `src/features/nodes/` | `@/features/nodes` |
| Menubar + dropdowns | `src/features/menubar/` | `@/features/menubar` |
| Monitoring dashboards + charts | `src/features/monitoring/` | `@/features/monitoring` |
| Shared UI primitives, chart math, modal primitives, window controls, Log + Settings sections | `src/features/ui/` | `@/features/ui` |
| IAM users, RBAC roles, wizard/role hooks, helpers & dialogs | `src/features/iam/` | `@/features/iam` |
| Node configuration, ingress/service/workload/internet settings + their modals | `src/features/config/` | `@/features/config` |
| Sidebars, canvas controls, SaveModal & layout helpers | `src/features/layout/` | `@/features/layout` |
| Application dialogs + modal state | `src/features/modals/` | `@/features/modals` |
| Cluster simulation engine | `src/features/simulation/` | `@/features/simulation` |
| K8s manifest generation + YAML viewer/runbook/readiness helpers | `src/features/manifest/` | `@/features/manifest` |
| Canvas graph layout, geometry & flow slice | `src/features/canvas/` | `@/features/canvas` |
| Application logging, throttling, retention & log slice | `src/features/logging/` | `@/features/logging` |
| Canvas scenario catalog + resource detector | `src/features/scenarios/` | `@/features/scenarios` |

**Migration complete.** `src/features/` now holds every product feature; the
former `src/activities/` and `src/components/` trees are gone. Shared platform
code (`store`, `lib`, `gateway`, `domain`, `hooks`, `constants`, `storage`,
`types`) stays at the top level by design.

Legacy paths for all migrated features have been **deleted**. The guard entries
assert the directories stay gone, so no one can re-introduce a one-line shim
folder. The guard test
`test/architecture/featureBoundaries.test.ts` enforces both rules.

### Deepening phase (lib/store → features)

Wave 5 moved whole **domain** modules out of `lib/`, not just UI areas:

| Feature | Moved from | Notes |
| --- | --- | --- |
| `simulation` | `lib/simulation*.ts`, `lib/domainSimulationEngine.ts` | The `SimulationContext` port stays in `@/domain/k8s/simulationContext`. |
| `manifest` | `lib/manifestGenerator.ts` + `lib/manifest/` | `generateCanvasYaml` replaces the old `lib/utils` `generateYaml` bridge, which was deleted to remove the `lib → features` cycle. |
| `canvas` | `lib/autoLayout.ts`, `lib/layoutGeometry.ts`, `store/slices/createFlowSlice.ts`, `store/deploymentYogaLayout.ts`, `store/helpers.ts` | Flow slice and canvas store helpers moved out of `store/`; `store/index.ts` no longer re-exports helpers. Chart math (`kubechart.ts`) now lives in `ui/`. Feature tests moved to `test/features/canvas/`. |
| `logging` | `lib/logger.ts`, `store/slices/createLogSlice.ts`, `store/handlers/logThrottle.ts`, `store/ui/simulationLogs.ts` | Domain is allowed to import only the `@/features/logging/logger` leaf (see `scripts/check-architecture.mjs`). Feature tests live in `test/features/logging/`. |
| `workload` | `lib/hpaConfig.ts`, `lib/hpaItems.ts`, `lib/vpaItems.ts`, `lib/vpaRecommendation.ts`, `lib/vpaSimulation.ts`, `lib/vpaHistoryStorage.ts`, `lib/resourceLimitHelpers.ts`, `lib/resourceLimitItems.ts` | HPA/VPA and resource-limit helpers now live beside framework/resource-settings UI. Feature tests live in `test/features/workload/`. |
| `iam` | `lib/rbacNodeHelpers.ts`, `lib/identityUtils.ts`, `store/ui/uiIamSlice.ts` | RBAC node helpers, identity utilities and the IAM store slice live with IAM UI. Feature tests live in `test/features/iam/`. |
| `nodes` | `store/handlers/nodeActions.ts`, `nodeClipboardHandlers.ts`, `nodeClipboardUtils.ts`, `nodeConfigUtils.ts`, `nodeDragHandlers.ts`, `nodeDragUtils.ts`, `nodeResizeHandlers.ts`, `nodeUtils.ts` | Node action/drag/resize/clipboard handlers moved from `store/handlers/` into the nodes feature; `createNodeSlice` imports them directly. Feature tests live in `test/features/nodes/`. |
| `simulation` | `lib/pvcAnalysis.ts`, `lib/serviceSelectorResolver.ts`, `lib/workerNodeHelpers.ts`, `store/slices/simulationManager.ts`, `store/ui/simulationRuntime.ts`, `store/ui/simulationTick.ts`, `store/ui/simulationTiming.ts` | PVC analysis, service selector resolution, worker-node routing and the simulation runtime/tick loop now live with the simulation engine. `store/ui/simulationTypes.ts` stays in `store/` because it is typed against `FlowState` and imported by logging. |
| `canvas` | `lib/podReplicaHelpers.ts`, `lib/podSizing.ts`, `lib/quickConnectHelpers.ts`, `lib/secretNodeHelpers.ts`, `store/layoutHelpers.ts` | Pod sizing/replica rendering, quick-connect geometry, secret node items and pod layout spacing moved beside the canvas layout engine. |
| `workload` | `lib/attachedResources.ts`, `lib/namespaceUtils.ts` | Attached-resource descriptors and node namespace resolution are shared workload-domain helpers used by canvas, config, nodes and simulation. |
| `ui` | `lib/autocompleteUtils.ts`, `lib/canvasControls.ts`, `lib/colors.ts`, `lib/contextMenuUtils.ts`, `lib/formTypes.ts`, `lib/icons/ArrowsFromAxisIcons.tsx` | Shared UI primitives (dropdown scrolling, canvas control definitions, color palette, context-menu positioning, form types, axis icons) moved under `ui/`. |
| `config` | `lib/ingressPaths.ts`, `lib/localAccess.ts`, `store/handlers/ingressEdgeYaml.ts` | Ingress path/local-access helpers and the ingress backend-edge YAML sync now live with the ingress configuration UI. |
| `terminal` | `lib/liveCommands.ts`, `store/handlers/liveCommandPort.ts` | Live Kube Console command builders and the dispatcher port moved into the terminal feature. |
| `nodes` | `lib/nodeLookup.ts`, `store/handlers/canvasAlignmentHelpers.ts` | Node lookup and alignment-guide helpers moved beside node actions/drag handlers. |
| `manifest` / `layout` / `menubar` | `lib/projectMapping.ts` (`layout`), `lib/tour.ts` (`menubar`) | Project mapping lives with backstage/save layout; the tour helper lives with the menubar. |
| `constants` / `gateway` | `lib/imageCharacteristics.ts` (`constants`), `lib/mocks.ts` (`gateway`) | Static runtime image profiles are constants; Wails browser mocks are a gateway adapter fallback. |

`lib/` now holds only genuinely shared helpers (`utils.ts`). `store/` keeps
application state composition, `FlowState` types, `useFlowStore`, `nodeHelpers`
(cross-feature orchestration), `uiHelpers` and the UI slices. Feature tests live
in `test/features/<name>/`, mirroring `src/features/<name>/`.

### Feature boundaries (E1)

Feature barrels (`src/features/<name>/index.ts`) are **public API for root,
`src/hooks`, and `App.tsx` only**. They must only re-export modules owned by
their own feature. Rules enforced by `scripts/check-architecture.mjs` and
`test/architecture/featureBoundaries.test.ts`:

- Feature barrels may not re-export `@/...` or `../...` modules.
- Code inside a feature must import another feature through its leaf module
  (`@/features/<other>/<module>`), never through `@/features/<other>` or a
  cross-feature relative path.
- The feature dependency graph must stay acyclic.

Cross-feature ownership moved during E1:

| Module | Owner |
| --- | --- |
| `kubechart.ts` | `ui` |
| `WindowControls.tsx`, `useWindowControls.ts` | `ui` |
| `useSidebarSync.ts` | `src/hooks/` (cross-window sync) |
| `kubeIamHelpers.ts`, `useKubeIamWizard.ts`, `useIAMUserEdit.ts`, `useRoleModal.ts`, `defaultPolicies.json` | `iam` |
| `logRetentionHelpers.ts`, `useLogRetentionSettings.ts` | `logging` |
| `hpaItemActions.ts`, `vpaItemActions.ts`, `resourceLimitItemActions.ts`, `libraryItemActions.ts` | `workload` |
| `IngressSettingsModal.tsx`, `ServiceSettingsModal.tsx`, `WorkloadPodsModal.tsx`, `workloadPodsModalHelpers.ts`, `InternetProfileModal.tsx`, `useInternetProfileModal.ts` | `config` |
| `SaveModal.tsx`, `useSaveModal.ts` | `layout` |

`src/features/nodes/index.ts` no longer re-exports `quickConnectHelpers`,
`rbacNodeHelpers`, or `resourceLimitHelpers`; import those from their owning
modules (`@/features/canvas/quickConnectHelpers`, `@/features/iam/rbacNodeHelpers`,
`@/features/workload/resourceLimitHelpers`) as leaf paths when crossing features.

### Modals cleanup (E3a / E3b)

Non-dialog domain helpers and shared primitives were moved out of `modals` into
their owning features:

| Module | Owner |
| --- | --- |
| `yamlManifestModel.ts`, `yamlReadinessPolicy.ts`, `yamlReadinessWarnings.ts`, `yamlRunbookBuilder.ts`, `yamlRunbookCleanupSteps.ts`, `yamlRunbookLocalSteps.ts`, `yamlRunbookModel.ts`, `yamlRunbookPrerequisiteSteps.ts`, `yamlSearchHelpers.ts`, `YamlModal.tsx`, `YamlRunbook.tsx`, `YamlManifestSidebar.tsx`, `YamlModalStepper.tsx`, `YamlModalFooter.tsx`, `YamlSearchBar.tsx` | `manifest` |
| `KubeIAMModal.tsx`, `RoleModal.tsx` | `iam` |
| `Modal.tsx`, `SettingsModalShell.tsx` | `ui` |
| `attachedResourceOverviewHelpers.ts`, `attachedResourceListHelpers.ts`, `ProfileModalParts.tsx`, `RecordedProfileList.tsx` | `workload` |

The profile chart math (`kubechart.ts`) was already moved to `ui` in E1.
Pod naming and replica-group helpers (`extractPodBaseName`,
`extractPodHashFromLabel`, `getPodReplicaGroupInfo`, workload component option
helpers) live in `domain/k8s/podReplicaGroupHelpers.ts` (see platform shared
helpers below) so `modals` no longer depends on `nodes` for ConfigMap/Secret
targeting. `extractPodBaseName` is imported from the domain leaf by `nodes`,
`config`, `modals`, and `hooks`.

### Large-file splits (E4)

Monolithic source files are split into cohesive helper modules inside the same
feature while keeping the original module as the public entrypoint.

| Original module | Extracted helpers |
| --- | --- |
| `canvas/createFlowSlice.ts` | `flowEdgeHelpers.ts`, `flowRoleHelpers.ts`, `flowNodeChangeHelpers.ts`, `flowConnectionSyncHelpers.ts`, `flowValidationHelpers.ts` |
| `nodes/nodeActions.ts` | `nodeUpdateSyncHelpers.ts`, `nodeFormEdgeSyncHelpers.ts`, `nodeGeometryHelpers.ts`, `nodeUpdateHelpers.ts` |
| `canvas/deploymentYogaLayout.ts` | `yogaEngine.ts`, `yogaAttachedNode.ts`, `cardContentHeights.ts`, `cardYogaLayout.ts`, `containerLayoutMetrics.ts`, `workloadLayoutEngine.ts` |
| `canvas/helpers.ts` | `nodeGraphHelpers.ts`, `podSyncHelpers.ts`, `workloadLayoutHelpers.ts`, `nodeSizeHelpers.ts`, `collisionResolutionHelpers.ts` |
| `nodes/nodeDragHandlers.ts` | `nodeDragContainerHelpers.ts`, `nodeDragReconcileHelpers.ts` |
| `modals/ResourcePrecedenceView.tsx` | `ResourcePrecedenceGroupCard.tsx`, `ResourcePrecedenceTable.tsx`, `resourcePrecedenceViewHelpers.ts` |
| `modals/WorkerBudgetModal.tsx` | `workerBudgetModalParts.tsx`, `WorkerBudgetContextMenu.tsx` |
| `modals/ConfigMapModal.tsx` | `ConfigMapFormView.tsx`, `configMapModalHandlers.ts`, `useConfigMapModalContainer.ts` |

A follow-up batch split the remaining >300-line feature modules in `ui`,
`config`, `simulation`, `manifest`, `layout`, `modals`, `nodes`, `canvas`,
`terminal`, `workload`, and `iam` into sibling helpers/subcomponents. Every
source file under `src/features/` is now ≤300 lines.

`src/lib/utils.ts` is a thin entrypoint re-exporting `classNames.ts`,
`stringHelpers.ts`, `ingressHostHelpers.ts`, and `resourceUnits.ts`. The
`safeRandom` primitive and pod-naming helpers stay defined in `utils.ts` so
existing `vi.spyOn(utils, 'safeRandom')` tests keep working.

A platform batch then split the remaining >300-line modules:
`gateway/WailsBackendGateway.ts` + `gateway/MockBackendGateway.ts` (per-domain
wails/mock ops modules), `App.tsx` (root `App*` subcomponents/hooks),
`hooks/useAppHelpers.ts`, `store/handlers/uiHelpers.ts`,
`store/useFlowStore.ts` (`flowStore.ts`, `flowAutosave.ts`, `flowHistory.ts`),
`constants/connections.ts`, and `types.ts` (`src/types/` topic files re-exported
by `types.ts`). Every source file under `frontend/src` is now ≤300 lines.

### Platform shared helpers (H)

Cross-feature helpers that are not owned by one product feature live in the
platform layers instead of a hub feature:

| Moved from | New platform location |
| --- | --- |
| `workload/podReplicaGroupHelpers.ts`, `namespaceUtils.ts`, `attachedResources.ts` | `domain/k8s/` |
| `workload/hpaConfig.ts`, `hpaItems.ts`, `vpaItems.ts`, `vpaRecommendation.ts`, `vpaSimulation.ts`, `vpaHistoryStorage.ts`, `resourceLimitItems.ts`, `resourceLimitHelpers.ts` | `domain/k8s/` |
| `simulation/workerNodeHelpers.ts`, `simulationRuntimeState.ts`, `pvcAnalysis*` cluster | `domain/k8s/` |
| `simulation/serviceSelectorResolver.ts`, `ui/autocompleteUtils.ts` | `lib/` |
| `ui/canvasControls.ts` | `constants/canvasControls.ts` |
| `ui/contextMenuUtils.ts` | `hooks/contextMenuUtils.ts` |
| `ui/formTypes.ts` | `types/formTypes.ts` |

The architecture guard asserts the old feature paths stay gone and are not
imported again.

### Feature test layout (E5)

Feature tests live in `test/features/<name>/`, mirroring `src/features/<name>/`.
Each migrated feature has its own test directory and every directory under
`test/features/` maps to a migrated feature. The former `test/activities/` and
`test/components/` trees were removed; the architecture guard
(`test/architecture/featureBoundaries.test.ts`) enforces this layout.

### Shared platform (stays outside `features/`)
| Area | Location | Notes |
| --- | --- | --- |
| Application state | `src/store/` | Zustand slices (`slices/`), UI slices (`ui/`), handlers (`handlers/`) |
| Backend boundary | `src/gateway/` | `IBackendGateway` + Wails/Mock adapters; the only way to reach Go |
| Domain rules | `src/domain/`, `src/lib/` | Simulation context/domain rules and shared helpers |
| Product features | `src/features/<name>/` | Feature UI, hooks, helpers and feature-local state |
| Shared UI/utilities | `src/hooks/`, `src/constants/` | Cross-feature primitives (`hooks/useSidebarSync.ts` lives here) |

### Log pipeline (end-to-end)
1. Producer → `addLog` / `addActivityLog` / `addTerminalLog` (store slices).
2. Audit write (always complete) → `writeLogFields` → `App.WriteLogFields`.
3. Go `logger.AppendCategorizedLogWithFields` → `history-*.jsonl` / `kubeconsole-*.jsonl`.
4. UI throttling (display only) → `features/logging/logThrottle.ts`.
5. Settings > Logs (retention/size cap) → `features/logging/useLogRetentionSettings.ts`
   + `features/ui/LogRetentionSettingsSection.tsx`.

### Adding a migrated feature
1. `git mv` the files into `src/features/<name>/`, keeping it move-only.
2. Add `src/features/<name>/index.ts` as the public barrel; rewrite internal
   imports to relative (`./x`) so the barrel never creates a cycle.
3. Leave re-export shims at the old paths so existing importers and tests pass.
4. Repoint importers in a follow-up change, then delete the shims.
5. Register the feature in `MIGRATED_FEATURES` inside the architecture guard test.

