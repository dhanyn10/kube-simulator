import type { Node } from '@xyflow/react';
import type { SuggestionItem } from './types';
import { splitTokens } from '@/lib/utils';
import {
  ADMIN_SUGGESTIONS,
  KUBECTL_TOP_COMMANDS,
  UTILITY_COMMANDS,
} from './catalog';
import { getDeploymentNames, getPodNames } from './canvasNames';
import {
  getKubectlSubcommandCandidates,
  getTopLevelKubectlCommands,
} from './candidates';
import { matchSequenceCandidates } from './sequenceHandlers';
import {
  selectRankedSuggestions,
  sortDisabledLast,
  trimSuggestionLabel,
} from './ranking';

const toSignatureText = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

/**
 * Builds a stable signature of every node field that affects autocomplete results
 * (identity, type, naming, replica data and attached resource names). Position and
 * other rendering-only changes are ignored so suggestions are not recomputed on drag.
 *
 * @param nodes - Array of active canvas nodes.
 * @returns Serialized signature string.
 */
export const getAutocompleteNodesSignature = (nodes: Node[]): string => {
  return nodes.map((node) => {
    const data = (node.data || {}) as Record<string, any>;
    const itemNames = (key: string): string => {
      const list = data[key];
      if (!Array.isArray(list)) return '';
      return list.map((item: any) => toSignatureText(item?.name)).filter(Boolean).join(',');
    };
    const suffixes = Array.isArray(data.replicaSuffixes)
      ? data.replicaSuffixes.map(toSignatureText).filter(Boolean).join(',')
      : '';
    return [
      toSignatureText(node.id),
      toSignatureText(node.type),
      toSignatureText(data.type),
      toSignatureText(data.label),
      toSignatureText(data.baseName),
      toSignatureText(data.workloadType),
      toSignatureText(data.podHash),
      toSignatureText(data.replicaSuffix),
      suffixes,
      toSignatureText(data.replicas),
      itemNames('roles'),
      itemNames('configMaps'),
      itemNames('secrets'),
    ].join('|');
  }).join('\n');
};

/**
 * Computes the filtered + trimmed suggestion list for the terminal input.
 *
 * Behavior:
 * - Admin-mode flows return `ADMIN_SUGGESTIONS` (password-gated); returns empty while awaiting the admin password.
 * - Sequence matches against deployment/pod names short-circuit with `matchSequenceCandidates`.
 * - "kubectl" prefix input → top-level commands or subcommand candidates per token count;
 *   other input → `UTILITY_COMMANDS` + `KUBECTL_TOP_COMMANDS`.
 * - Non-empty input with no tokens → empty list (user is mid-command).
 *
 * @param input - Current user input in the terminal form.
 * @param nodes - Active canvas nodes (used for dynamic names).
 * @param isAdminAuthenticated - Whether the user is authenticated in admin mode.
 * @param isAwaitingAdminPassword - Whether an admin password entry is pending.
 * @returns Up to 10 unique, trimmed suggestions; empty when input is blank or awaiting password.
 */
export const getAutocompleteSuggestions = (
  input: string,
  nodes: Node[],
  isAdminAuthenticated = false,
  isAwaitingAdminPassword = false
): SuggestionItem[] => {
  if (isAwaitingAdminPassword || !input?.trim()) return [];

  if (isAdminAuthenticated) {
    return selectRankedSuggestions(ADMIN_SUGGESTIONS, input);
  }

  const norm = input.toLowerCase();
  const deployNames = getDeploymentNames(nodes);
  const podNames = getPodNames(nodes);

  const seqResult = matchSequenceCandidates(norm, deployNames, podNames, nodes);
  if (seqResult) {
    return sortDisabledLast(seqResult).map(item => trimSuggestionLabel(item, input));
  }

  const trimmedLower = input.trim().toLowerCase();
  const tokens = splitTokens(trimmedLower);
  let candidates: SuggestionItem[] = [];

  if (tokens[0] === 'kubectl' || 'kubectl'.startsWith(tokens[0])) {
    candidates = tokens.length === 1
      ? getTopLevelKubectlCommands(deployNames, podNames)
      : getKubectlSubcommandCandidates(tokens[1], nodes);
  } else {
    candidates = [...UTILITY_COMMANDS, ...KUBECTL_TOP_COMMANDS];
  }

  return selectRankedSuggestions(candidates, input);
};

/**
 * Computes the inline ghost completion suffix for the current command input.
 * Only returns a suffix when the active/first actionable suggestion extends
 * the typed input and does not require choosing a sub-item.
 */
export const resolveInlineCompletion = (
  input: string,
  suggestions: SuggestionItem[],
  activeIndex?: number
): string => {
  if (!input || input.includes('\n') || suggestions.length === 0) return '';
  const normalizedInput = input.toLowerCase();

  const isInlineCandidate = (item: SuggestionItem): boolean => {
    if (!item || item.disabled) return false;
    if (item.subItems && item.subItems.length > 0) return false;
    if (item.value.length <= input.length) return false;
    return item.value.toLowerCase().startsWith(normalizedInput);
  };

  const candidate = activeIndex !== undefined && activeIndex >= 0
    ? suggestions[activeIndex]
    : suggestions.find(isInlineCandidate);

  if (!candidate || !isInlineCandidate(candidate)) return '';
  return candidate.value.slice(input.length);
};
