/**
 * Regex-free string parsing helpers shared across frontend layers.
 * Every helper runs in linear time to avoid regex backtracking risks.
 */

const isDigitChar = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? -1;
  return code >= 48 && code <= 57;
};

const isLowerAlnumChar = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? -1;
  return (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
};

const isAllDigits = (value: string): boolean => {
  if (value.length === 0) return false;
  for (let i = 0; i < value.length; i++) {
    if (!isDigitChar(value.charAt(i))) return false;
  }
  return true;
};

const isWhitespaceChar = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? -1;
  return code === 32 || code === 9 || code === 10 || code === 13;
};

export const stripVersionPrefix = (value: string): string => {
  if (value.startsWith('v') || value.startsWith('V')) {
    return value.slice(1);
  }
  return value;
};

export const stripTrailingNumberSuffix = (value: string): string => {
  const idx = value.lastIndexOf('-');
  if (idx < 0) return value;
  if (!isAllDigits(value.slice(idx + 1))) return value;
  return value.slice(0, idx);
};

export const stripPodHashSuffix = (value: string): string => {
  let result = value;
  for (;;) {
    const idx = result.lastIndexOf('-');
    if (idx < 0) break;
    const tail = result.slice(idx + 1);
    if (tail.length !== 5) break;
    let allAllowed = true;
    for (let i = 0; i < tail.length; i++) {
      if (!isLowerAlnumChar(tail.charAt(i))) {
        allAllowed = false;
        break;
      }
    }
    if (!allAllowed) break;
    result = result.slice(0, idx);
  }
  return result;
};

export const replaceWhitespaceWithDash = (value: string): string => {
  let result = '';
  let lastWasDash = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value.charAt(i);
    if (isWhitespaceChar(ch)) {
      if (!lastWasDash) {
        result += '-';
        lastWasDash = true;
      }
    } else {
      result += ch;
      lastWasDash = false;
    }
  }
  return result;
};

export const splitTokens = (value: string): string[] => {
  const tokens: string[] = [];
  let current = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value.charAt(i);
    if (isWhitespaceChar(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
};

const REGEX_META_CHARS = new Set(['.', '+', '*', '?', '^', '$', '{', '}', '(', ')', '[', ']', '\\', '/', '-']);

export const escapeRegExpMeta = (value: string): string => {
  let result = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value.charAt(i);
    if (REGEX_META_CHARS.has(ch)) result += '\\' + ch;
    else result += ch;
  }
  return result;
};
