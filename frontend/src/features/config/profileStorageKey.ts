/**
 * Mirrors the backend `SanitizeProfileFilename` helper so the UI can detect
 * profile names that resolve to the same on-disk JSON file.
 */
export const sanitizeProfileFilename = (name: string): string => {
  const sanitized = name.toLowerCase().replaceAll(' ', '_');
  let filename = '';
  for (const char of sanitized) {
    if ((char >= 'a' && char <= 'z') || (char >= '0' && char <= '9') || char === '_' || char === '-') {
      filename += char;
    }
  }
  return filename || 'profile';
};

/** Returns true when two profile names would be stored in the same file. */
export const hasSameProfileStorageKey = (left: string, right: string): boolean =>
  sanitizeProfileFilename(left) === sanitizeProfileFilename(right);
