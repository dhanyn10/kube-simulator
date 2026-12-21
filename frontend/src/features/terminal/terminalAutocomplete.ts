export type { SuggestionItem, CommandSpecNode } from './autocomplete/types';
export {
  ADMIN_SUGGESTIONS,
  KUBECTL_TOP_COMMANDS,
  CONFIG_SUBCOMMANDS,
  GET_SUBCOMMANDS,
  UTILITY_COMMANDS,
  COMMAND_SPEC_TREE,
  ADMIN_SPEC_TREE,
} from './autocomplete/catalog';
export {
  getDeploymentNames,
  getPodNames,
  getRoleBindingNames,
  getRoleNames,
  getConfigMapNames,
  getSecretNames,
} from './autocomplete/canvasNames';
export { getKubectlSubcommandCandidates } from './autocomplete/candidates';
export { trimSuggestionLabel } from './autocomplete/ranking';
export {
  getAutocompleteNodesSignature,
  getAutocompleteSuggestions,
  resolveInlineCompletion,
} from './autocomplete/suggestions';
