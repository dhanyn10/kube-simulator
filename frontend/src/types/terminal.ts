/** Outcome recorded for an executed Kube Console command. */
export type TerminalCommandStatus = 'success' | 'failure';

/** A single Kube Console command entry shown by the `history` command. */
export interface CommandHistoryEntry {
  /** Unique identifier for the command history entry. */
  id: string;
  /** Displayed command string (passwords are masked). */
  command: string;
  /** ISO-formatted timestamp indicating when the command was executed. */
  timestamp: string;
  /** Outcome captured immediately after the command ran, when available. */
  status?: TerminalCommandStatus;
}
