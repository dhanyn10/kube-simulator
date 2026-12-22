import { HPA_DEFAULT_TARGET_CPU } from '@/features/workload/hpaConfig';

export interface ParsedHpaToken {
  readonly hasHpa: boolean;
  readonly target: number;
}

/**
 * Parses the primitive HPA store token (`"hasHpa:target"`) used to avoid
 * re-renders, falling back to the shared CPU target for missing or invalid values.
 */
export const parseHpaToken = (token: string): ParsedHpaToken => {
  const [hasHpaStr, targetStr] = token.split(':');
  return {
    hasHpa: hasHpaStr === 'true',
    target: Number(targetStr) || HPA_DEFAULT_TARGET_CPU,
  };
};
