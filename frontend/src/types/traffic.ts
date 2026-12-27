/** A single request mix entry in a traffic weight profile. */
export interface TrafficWeightEntry {
  /** Stable identifier used for editing and React keys. */
  id: string;
  /** Human-readable operation label (for example "upload/KTP"). */
  label: string;
  /** Relative probability in the range 0..1; entries are normalized by their sum. */
  probability: number;
  /** Multiplier applied to incoming traffic when this entry is selected. */
  weight: number;
}

/**
 * Traffic weight / mix profile.
 *
 * The internet connection profile controls how much traffic arrives over time;
 * this profile controls how heavy that traffic is by assigning a multiplier
 * to randomly selected request types.
 */
export interface TrafficWeightProfile {
  name: string;
  entries: TrafficWeightEntry[];
  timestamp?: number;
}

/** Snapshot of an internet traffic profile stored inside a combined profile. */
export interface CombinedTrafficSnapshot {
  name: string;
  hourly: Record<string, number>;
  daily?: Record<string, number>;
  timestamp?: number;
}

/**
 * Named snapshot pairing a traffic volume profile with a traffic weight/mix
 * profile. Saved snapshots stay intact when the source profiles are renamed
 * or deleted.
 */
export interface CombinedProfile {
  name: string;
  trafficProfile: CombinedTrafficSnapshot;
  weightProfile: TrafficWeightProfile;
  timestamp?: number;
}
