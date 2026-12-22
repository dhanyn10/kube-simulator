/**
 * Shared types and constants for the YAML deployment runbook.
 */

import { toWindowsDisplayPath } from '@/lib/utils';

/**
 * Windows hosts file path formatted safely for user guidance without triggering escape rules.
 */
export const WINDOWS_HOSTS_PATH = toWindowsDisplayPath('C:/Windows/System32/drivers/etc/hosts');

/**
 * A single command that a user can copy and run from the YAML deployment runbook.
 */
export interface YamlRunbookCommand {
  readonly command: string;
}

/**
 * Stages in the 4-step deployment, verification, and cleanup workflow (matching CI/CD pipeline stages).
 */
export type YamlStage = 'prerequisites' | 'manifest' | 'deploy' | 'cleanup' | 'localhost';

/**
 * One numbered, user-facing step in the YAML deployment runbook.
 */
export interface YamlRunbookStep {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly commands: YamlRunbookCommand[];
  readonly stage: YamlStage;
  /** True when this step is needed before applying the manifest. */
  readonly requiresSetup?: boolean;
  /** Warnings are highlighted so the user cannot miss an incomplete canvas. */
  readonly tone?: 'warning';
  /**
   * Preconditions shown as a highlighted "Before you start" alert (e.g. tools
   * that must already be installed). Distinct from `notes`, which is plain info.
   */
  readonly requirements?: string[];
  /** Marks a step as an alternative path (e.g. Helm instead of vpa-up.sh). */
  readonly alternative?: boolean;
  /** Plain explanatory text. Never put runnable commands here. */
  readonly notes?: string[];
  /** Local URLs the user can open after starting a port-forward. */
  readonly urls?: string[];
}

export const VPA_REPO_URL = 'https://github.com/kubernetes/autoscaler.git';
export const VPA_INSTALL_DIR = 'autoscaler/vertical-pod-autoscaler';
// Kept for the cross-platform teardown fallback below.
export const VPA_CRD_MANIFEST_URL =
  'https://raw.githubusercontent.com/kubernetes/autoscaler/master/vertical-pod-autoscaler/deploy/vpa-v1-crd-gen.yaml';
export const VPA_RBAC_MANIFEST_URL =
  'https://raw.githubusercontent.com/kubernetes/autoscaler/master/vertical-pod-autoscaler/deploy/vpa-rbac.yaml';
