/**
 * Modals feature — every application dialog plus the hooks/helpers that drive them.
 *
 * This barrel only re-exports modules owned by the feature. Domain helpers and
 * primitives owned by another feature are imported from their owning module
 * directly: YAML/runbook helpers live in `manifest`, IAM dialogs in `iam`, and
 * the shared `Modal`/`SettingsModalShell` primitives in `ui`.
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

export * from './LogModal';
export * from './ScenarioModal';
export * from './SettingsModal';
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

export { default as AboutDialog } from './AboutDialog';
