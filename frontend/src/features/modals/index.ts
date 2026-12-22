/**
 * Modals feature — every application dialog plus the hooks/helpers that drive them.
 *
 * This barrel only re-exports modules owned by the feature. Helpers that belong
 * to another feature (IAM, logging, config, layout, canvas/UI chart math) or to
 * `@/storage` are imported from their owning module directly.
 *
 * `AboutDialog` is a default export, so it must be re-exported by name.
 */
export * from './logExport';
export * from './useLogModal';
export * from './attachedResourceListHelpers';
export * from './configMapModalHelpers';
export * from './useAutocompletePortal';
export * from './useConfigMapModal';
export * from './useSecretModal';
export * from './secretModalHelpers';
export * from './useHpaModal';
export * from './useResourceLimitModal';
export * from './terminalCommandTreeHelpers';
export * from './aboutDialogHelpers';
export * from './useAboutDialog';
export * from './useSettingsModal';
export * from './attachedResourceOverviewHelpers';
export * from './useResourceColumnVisibility';
export * from './useKeyValueModalState';
export type {
  YamlRunbookCommand,
  YamlRunbookStep,
  YamlStage,
} from './yamlRunbookModel';
export {
  analyzeLocalTestReadiness,
} from './yamlReadinessWarnings';
export { getLocalPodCeiling } from './yamlReadinessPolicy';
export {
  buildYamlRunbook,
  getStepsByStage,
} from './yamlRunbookBuilder';
export * from './yamlSearchHelpers';

export * from './LogModal';
export * from './Modal';
export * from './ScenarioModal';
export * from './YamlModal';
export * from './SettingsModal';
export * from './RoleModal';
export * from './RoleListModal';
export * from './ConfigMapModal';
export * from './ConfigMapListModal';
export * from './ConfigMapListView';
export * from './ConfigMapPrecedenceView';
export * from './configMapPrecedenceHelpers';
export * from './ConfigMapComponentSection';
export * from './ConfigMapImportDataDropdown';
export * from './SecretModal';
export * from './SecretListModal';
export * from './SecretListView';
export * from './ResourceListView';
export * from './ResourceModalFooter';
export * from './ResourcePrecedenceView';
export * from './HPAModal';
export * from './HPAListModal';
export * from './VPAModal';
export * from './VPAListModal';
export * from './ResourceLimitModal';
export * from './ResourceLimitListModal';
export * from './ResourceManager';
export * from './KubeIAMModal';
export * from './TerminalCommandTreeModal';
export * from './AttachedResourceOverviewModal';
export * from './WorkerBudgetModal';
export * from './AttachedResourceListModal';
export * from './KeyValueFormSection';
export * from './ProfileModalParts';
// `RecordedProfileList` re-declares `ProfileAccent`/`ProfileColorMode` with a
// different shape; re-export only its remaining public API to avoid a clash.
export { RecordedProfileList } from './RecordedProfileList';
export * from './SecretImportDataDropdown';
export * from './SettingsModalShell';
export * from './YamlRunbook';
export * from './YamlSearchBar';

export { default as AboutDialog } from './AboutDialog';
