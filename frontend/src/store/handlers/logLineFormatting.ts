/** A log line split into timestamp, message, and repeat count. */
export interface ParsedLogLine {
  timestamp: string | null;
  coreMessage: string;
  count: number;
}

const parseTimestampPrefix = (line: string): { timestamp: string | null; rest: string } => {
  if (line.startsWith('[')) {
    const closeBracketIdx = line.indexOf(']');
    if (closeBracketIdx > 0 && closeBracketIdx <= 40) {
      return {
        timestamp: line.slice(1, closeBracketIdx),
        rest: line.slice(closeBracketIdx + 1).trimStart(),
      };
    }
  }
  return { timestamp: null, rest: line };
};

const parseRepeatCountSuffix = (rest: string): { coreMessage: string; count: number } => {
  if (rest.endsWith(')')) {
    const openParenIdx = rest.lastIndexOf(' (x');
    if (openParenIdx !== -1) {
      const countStr = rest.slice(openParenIdx + 3, -1);
      const parsedNum = Number(countStr);
      if (!Number.isNaN(parsedNum) && parsedNum > 1 && parsedNum < 1_000_000) {
        return {
          coreMessage: rest.slice(0, openParenIdx),
          count: parsedNum,
        };
      }
    }
  }
  return { coreMessage: rest, count: 1 };
};

/**
 * Parses a log line string, separating optional timestamp prefix and repeat count suffix.
 */
export const parseLogLine = (line: string): ParsedLogLine => {
  const { timestamp, rest } = parseTimestampPrefix(line);
  const { coreMessage, count } = parseRepeatCountSuffix(rest);
  return { timestamp, coreMessage, count };
};

/**
 * Re-constructs a log line with optional timestamp and repeat count suffix.
 */
export const formatLogLineWithCount = (
  coreMessage: string,
  timestamp: string | null,
  count: number
): string => {
  const prefix = timestamp ? `[${timestamp}] ` : '';
  const suffix = count > 1 ? ` (x${count})` : '';
  return `${prefix}${coreMessage}${suffix}`;
};

/**
 * Deduplicates consecutive similar log lines by updating the timestamp in-place
 * and incrementing the repeat counter badge (e.g. `(x2)`, `(x3)`).
 */
export const deduplicateOrAppendLogLine = (
  existingLines: string[],
  newLine: string
): string[] => {
  const lastLine = existingLines.at(-1);
  if (!lastLine) {
    return [newLine];
  }

  const lastParsed = parseLogLine(lastLine);
  const newParsed = parseLogLine(newLine);

  if (lastParsed.coreMessage === newParsed.coreMessage) {
    const nextTimestamp = newParsed.timestamp ?? lastParsed.timestamp;
    const updatedLine = formatLogLineWithCount(
      lastParsed.coreMessage,
      nextTimestamp,
      lastParsed.count + 1
    );
    return [...existingLines.slice(0, -1), updatedLine];
  }

  return [...existingLines, newLine];
};

/**
 * Sequentially appends and deduplicates an array of log lines.
 */
export const deduplicateOrAppendLogLines = (
  existingLines: string[],
  newLines: string[]
): string[] => {
  let result = existingLines;
  for (const line of newLines) {
    result = deduplicateOrAppendLogLine(result, line);
  }
  return result;
};
