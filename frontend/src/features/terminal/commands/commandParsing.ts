

export const splitWhitespace = (input: string): string[] => {
  const tokens: string[] = [];
  let current = '';
  for (const ch of input.trim()) {
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
};

export const isAllowedChars = (value: string, extraChars: string): boolean => {
  if (!value) return false;
  const lower = value.toLowerCase();
  for (const ch of lower) {
    const isAlnum = (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'z');
    if (!isAlnum && !extraChars.includes(ch)) return false;
  }
  return true;
};

export const isUnsignedInteger = (value: string): boolean => {
  if (!value) return false;
  for (const ch of value) {
    if (ch < '0' || ch > '9') return false;
  }
  return true;
};

export const parseKindSlashName = (token: string): { kind: string; name: string } | null => {
  const slash = token.indexOf('/');
  if (slash <= 0 || slash === token.length - 1 || token.includes('/', slash + 1)) return null;
  const kind = token.slice(0, slash).toLowerCase();
  const name = token.slice(slash + 1).toLowerCase();
  if (!isAllowedChars(kind, '-') || !isAllowedChars(name, '-')) return null;
  return { kind, name };
};

export const startsWithKeyword = (tokens: string[], keywords: string[]): boolean =>
  tokens.slice(0, keywords.length).every((token, index) => token.toLowerCase() === keywords[index]);
