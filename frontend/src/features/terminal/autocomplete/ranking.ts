import type { SuggestionItem } from './types';
import { splitTokens } from '@/lib/utils';

const trimByDirectPrefix = (item: SuggestionItem, rawInput: string): string | null => {
  if (!rawInput.includes(' ') && !rawInput.includes('=')) return null;
  if (!item.value.toLowerCase().startsWith(rawInput.toLowerCase())) return null;

  const valRest = item.value.slice(rawInput.length).trim();
  if (!valRest) return null;

  if (item.label.toLowerCase().startsWith(rawInput.toLowerCase())) {
    const labelRest = item.label.slice(rawInput.length).trim();
    if (labelRest) return labelRest;
  }
  return valRest;
};

const countWordMatches = (
  labelWords: string[],
  targetWords: string[],
  strictIndex = false
): number => {
  let count = 0;
  while (count < labelWords.length && count < targetWords.length) {
    const word = labelWords[count] as string;
    const wordLower = word.toLowerCase();
    const isMatch = strictIndex
      ? wordLower === targetWords[count]
      : targetWords.includes(wordLower);
    if (!isMatch) break;
    count++;
  }
  return count;
};

const trimByFullWords = (item: SuggestionItem, trimmedInput: string): string | null => {
  const prefixSpace = `${trimmedInput} `;
  if (item.label.toLowerCase().startsWith(prefixSpace)) {
    const rest = item.label.slice(trimmedInput.length + 1).trim();
    if (rest) return rest;
  }

  if (item.value.toLowerCase().startsWith(prefixSpace)) {
    const valRest = item.value.slice(trimmedInput.length + 1).trim();
    if (!valRest) return null;

    const labelWords = splitTokens(item.label);
    const matchCount = countWordMatches(labelWords, splitTokens(trimmedInput));
    if (matchCount > 0 && matchCount < labelWords.length) {
      const labelRest = labelWords.slice(matchCount).join(' ').trim();
      if (labelRest) return labelRest;
    }
    return valRest;
  }

  return null;
};

const getCompletedPrefix = (rawInput: string): string => {
  if (rawInput.endsWith(' ')) return rawInput;
  const lastSpaceIdx = rawInput.lastIndexOf(' ');
  return lastSpaceIdx !== -1 ? rawInput.slice(0, lastSpaceIdx + 1) : '';
};

const trimByPartialWord = (item: SuggestionItem, completedPrefix: string): string | null => {
  const completedPrefixLower = completedPrefix.toLowerCase();
  const completedTrimmedLower = completedPrefix.trim().toLowerCase();

  if (item.label.toLowerCase().startsWith(completedPrefixLower)) {
    const rest = item.label.slice(completedPrefix.length).trim();
    if (rest) return rest;
  } else if (item.label.toLowerCase().startsWith(`${completedTrimmedLower} `)) {
    const rest = item.label.slice(completedTrimmedLower.length + 1).trim();
    if (rest) return rest;
  }

  if (item.value.toLowerCase().startsWith(completedPrefixLower)) {
    const valRest = item.value.slice(completedPrefix.length).trim();
    if (!valRest) return null;

    const labelWords = splitTokens(item.label);
    const compWords = splitTokens(completedTrimmedLower);
    const matchCount = countWordMatches(labelWords, compWords, true);

    if (matchCount > 0 && matchCount < labelWords.length) {
      const labelRest = labelWords.slice(matchCount).join(' ').trim();
      if (labelRest) return labelRest;
    }
    return valRest;
  }

  return null;
};

/**
 * Trims a suggestion's display label against user input, preferring the longest
 * word-prefix match so the dropdown shows the already-typed portion and the remainder
 * (e.g. typing "kubectl ge" -> label "pods" for suggestion "kubectl get pods").
 *
 * @param item - Suggestion item to trim (kept if no match applies).
 * @param input - Current user input string.
 * @returns A copy of `item` with the trimmed `label`, or the original when nothing matches.
 */
export const trimSuggestionLabel = (item: SuggestionItem, input: string): SuggestionItem => {
  const trimmed = input?.trim();
  if (!trimmed) return item;

  const directMatch = trimByDirectPrefix(item, input);
  if (directMatch) return { ...item, label: directMatch };

  const fullWordMatch = trimByFullWords(item, trimmed.toLowerCase());
  if (fullWordMatch) return { ...item, label: fullWordMatch };

  const completedPrefix = getCompletedPrefix(input);
  if (completedPrefix) {
    const partialMatch = trimByPartialWord(item, completedPrefix);
    if (partialMatch) return { ...item, label: partialMatch };
  }

  return item;
};

/** Keeps disabled suggestions visible as hints but after all actionable items. */
export const sortDisabledLast = (items: SuggestionItem[]): SuggestionItem[] =>
  [...items].sort((a, b) => Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)));

const splitSearchTokens = (value: string): string[] => splitTokens(value.toLowerCase());

const matchesWordPrefixSequence = (text: string, queryTokens: string[]): boolean => {
  const words = splitTokens(text);
  if (queryTokens.length === 0 || queryTokens.length > words.length) return false;
  return queryTokens.every((token, index) => words[index].startsWith(token));
};

const startsAnyWordWith = (text: string, token: string): boolean => {
  if (!token) return false;
  return splitTokens(text).some(word => word.startsWith(token));
};

const isSubsequence = (needle: string, haystack: string): boolean => {
  if (!needle) return false;
  let needleIndex = 0;
  for (const char of haystack) {
    if (needleIndex < needle.length && char === needle[needleIndex]) {
      needleIndex++;
    }
  }
  return needleIndex === needle.length;
};

const rankTextMatch = (
  text: string,
  query: string,
  queryTokens: string[],
  lastToken: string
): number | null => {
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  if (matchesWordPrefixSequence(text, queryTokens)) return 2;
  if (startsAnyWordWith(text, lastToken)) return 3;
  if (isSubsequence(query, text)) return 4;
  if (text.includes(query)) return 5;
  if (lastToken && text.includes(lastToken)) return 6;
  return null;
};

const scoreSuggestion = (
  item: SuggestionItem,
  query: string,
  queryTokens: string[],
  lastToken: string
): number | null => {
  const valueRank = rankTextMatch(item.value.toLowerCase(), query, queryTokens, lastToken);
  const labelRank = rankTextMatch(item.label.toLowerCase(), query, queryTokens, lastToken);
  const weightedLabelRank = labelRank === null ? null : labelRank + 2;
  if (valueRank === null) return weightedLabelRank;
  if (weightedLabelRank === null) return valueRank;
  return Math.min(valueRank, weightedLabelRank);
};

export const selectRankedSuggestions = (
  candidates: SuggestionItem[],
  input: string,
  limit = 10
): SuggestionItem[] => {
  const query = input.trim().toLowerCase();
  const queryTokens = splitSearchTokens(query);
  const lastToken = queryTokens.at(-1) ?? '';

  const ranked = candidates
    .map((item, index) => ({
      item,
      index,
      rank: scoreSuggestion(item, query, queryTokens, lastToken) ?? Number.POSITIVE_INFINITY,
    }))
    .filter(entry => Number.isFinite(entry.rank))
    .sort((a, b) => a.rank - b.rank || a.index - b.index);

  const seenValues = new Set<string>();
  const uniqueSuggestions: SuggestionItem[] = [];
  for (const entry of ranked) {
    if (seenValues.has(entry.item.value)) continue;
    seenValues.add(entry.item.value);
    uniqueSuggestions.push(trimSuggestionLabel(entry.item, input));
  }

  return sortDisabledLast(uniqueSuggestions).slice(0, limit);
};
