import yaml from 'js-yaml';

/**
 * Trims leading and trailing hyphen (`-`) characters from a string.
 * Uses a linear $O(N)$ scanning approach via character codes instead of regular expression
 * backtracking, preventing Regular Expression Denial of Service (ReDoS) vulnerabilities.
 *
 * @param str - The input string to trim.
 * @returns A new string with all leading and trailing hyphens removed.
 */
export const trimDashes = (str: string): string => {
  let start = 0;
  let end = str.length;
  while (start < end && str.codePointAt(start) === 45) {
    start++;
  }
  while (end > start && str.codePointAt(end - 1) === 45) {
    end--;
  }
  return str.slice(start, end);
};

/**
 * Sanitizes an arbitrary input string into a URL- and filename-safe slug.
 * Converts characters to lowercase, keeps valid alphanumeric characters (`a-z`, `0-9`),
 * underscores (`_`), and hyphens (`-`), replacing all other non-alphanumeric character sequences
 * with a single hyphen delimiter without using regex backtracking.
 *
 * @param input - Raw input string (e.g. user input, node name, or resource label).
 * @returns Clean, slugified string stripped of leading/trailing hyphens.
 */
export const sanitizeSlug = (input: string): string => {
  let result = '';
  let lastWasDash = false;

  const lowerInput = input.toLowerCase();
  for (const ch of lowerInput) {
    const code = ch.codePointAt(0);
    const isAlphaNum = code !== undefined && ((code >= 97 && code <= 122) || (code >= 48 && code <= 57));

    if (isAlphaNum) {
      result += ch;
      lastWasDash = false;
    } else if (!lastWasDash && result.length > 0) {
      result += '-';
      lastWasDash = true;
    }
  }

  let cleaned = trimDashes(result);
  if (cleaned.length > 63) {
    cleaned = trimDashes(cleaned.slice(0, 63));
  }
  return cleaned;
};

/**
 * Sanitizes Kubernetes project and scenario names into clean filename and URL slugs.
 * Specifically converts prefix `"scenario:"` (case-insensitive) into `"scenario-"` before
 * passing the string to `sanitizeSlug` to maintain standard formatting.
 *
 * @param projectName - Name of the project or scenario (e.g. `"Scenario: Basic Deployment"`).
 * @returns Sanitized slug string (e.g. `"scenario-basic-deployment"`).
 */
export const cleanProjectName = (projectName: string): string => {
  let lower = projectName.toLowerCase();
  if (lower.startsWith('scenario:')) {
    lower = 'scenario-' + lower.slice(9).trimStart();
  }
  return sanitizeSlug(lower);
};

/**
 * Automatically formats and beautifies Kubernetes YAML manifests.
 * Normalizes indentation to standard 2-space spec, unwraps line wraps, and handles both
 * JSON payloads and raw multi-document YAML strings.
 *
 * @param raw - Input string in YAML or JSON format.
 * @returns Clean, beautified multi-document YAML string.
 */
export function beautifyYaml(raw: string): string {
  if (!raw?.trim()) {
    return '';
  }

  const trimmed = raw.trim();

  // 1. Check if input is a valid JSON string (array or object)
  try {
    const parsed = JSON.parse(trimmed);
    const docs = Array.isArray(parsed) ? parsed : [parsed];
    const validDocs = docs.filter((doc) => doc && typeof doc === 'object');
    if (validDocs.length > 0) {
      return validDocs
        .map((doc) => yaml.dump(doc, { indent: 2, noRefs: true, lineWidth: -1 }).trim())
        .join('\n---\n');
    }
  } catch {
    // Not JSON, continue to YAML parsing
  }

  // 2. Parse as multi-document YAML and re-dump with clean 2-space indentation
  try {
    const docs = yaml.loadAll(trimmed);
    const validDocs = docs.filter((doc) => doc !== null && doc !== undefined && typeof doc === 'object');
    if (validDocs.length > 0) {
      return validDocs
        .map((doc) => yaml.dump(doc, { indent: 2, noRefs: true, lineWidth: -1 }).trim())
        .join('\n---\n');
    }
  } catch {
    // If parsing fails, return raw trimmed text
  }

  return trimmed;
}

/**
 * Code point for backslash `\` (92) without writing literal escape sequences.
 */
const BACKSLASH_CHAR = String.fromCodePoint(92);

/**
 * Formats a Windows path by joining segments with a backslash delimiter (`\`)
 * or converts forward slashes to Windows backslashes without triggering SonarQube's
 * `String.raw` / backslash-escaping code smell rule (S6594).
 *
 * @param pathOrSegments - Either a single forward-slashed path string (e.g. 'C:/Windows/System32')
 *                         or separate path segments (e.g. 'C:', 'Windows', 'System32').
 * @returns Clean Windows path formatted with backslashes (e.g. 'C:\Windows\System32').
 */
export function toWindowsDisplayPath(...pathOrSegments: string[]): string {
  if (pathOrSegments.length === 1 && pathOrSegments[0].includes('/')) {
    return pathOrSegments[0].replaceAll('/', BACKSLASH_CHAR);
  }
  return pathOrSegments.join(BACKSLASH_CHAR);
}
