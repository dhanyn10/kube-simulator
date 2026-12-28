/** Zero-pads a numeric date/time component to two digits. */
const pad2 = (value: number): string => String(value).padStart(2, '0');

/**
 * Generates a default combined profile name formatted as
 * `combine-dd-mm-yyyy-hh-mm-ss`. Users can edit the prefilled name.
 */
export const generateCombinedProfileKey = (now: Date = new Date()): string => {
  const day = pad2(now.getDate());
  const month = pad2(now.getMonth() + 1);
  const year = now.getFullYear();
  const hours = pad2(now.getHours());
  const minutes = pad2(now.getMinutes());
  const seconds = pad2(now.getSeconds());
  return `combine-${day}-${month}-${year}-${hours}-${minutes}-${seconds}`;
};
