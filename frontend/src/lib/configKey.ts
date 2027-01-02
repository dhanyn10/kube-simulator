const isConfigKeyChar = (ch: string): boolean =>
  (ch >= 'A' && ch <= 'Z') ||
  (ch >= 'a' && ch <= 'z') ||
  (ch >= '0' && ch <= '9') ||
  ch === '_' ||
  ch === '.' ||
  ch === '-';

/**
 * Sanitizes a ConfigMap or Secret key to conform to Kubernetes key naming conventions
 * (alphanumeric characters, '-', '_' or '.').
 */
export const sanitizeConfigKey = (key: string): string => {
  if (!key) return '';
  const trimmed = key.trim();
  let sanitized = '';
  for (let charIndex = 0; charIndex < trimmed.length; charIndex++) {
    const ch = trimmed.charAt(charIndex);
    sanitized += isConfigKeyChar(ch) ? ch : '_';
  }
  let result = '';
  let lastWasUnderscore = false;
  for (let charIndex = 0; charIndex < sanitized.length; charIndex++) {
    const ch = sanitized.charAt(charIndex);
    if (ch === '_') {
      if (!lastWasUnderscore) {
        result += '_';
        lastWasUnderscore = true;
      }
    } else {
      result += ch;
      lastWasUnderscore = false;
    }
  }
  return result;
};
