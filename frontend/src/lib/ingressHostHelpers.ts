/**
 * Validates whether a given host string complies with Kubernetes RFC 1123 DNS subdomain standards.
 * Each DNS label must be 1-63 alphanumeric characters or dashes, cannot start/end with a dash,
 * and total length must not exceed 253 characters.
 *
 * @param host - Host string to validate.
 * @returns True if valid RFC 1123 DNS subdomain.
 */
export const isValidRfc1123Host = (host: string): boolean => {
  if (!host || host.length > 253) return false;
  const labels = host.split('.');
  const labelRegex = /^[a-z0-9-]+$/;
  return labels.every(
    (label) =>
      label.length >= 1 &&
      label.length <= 63 &&
      !label.startsWith('-') &&
      !label.endsWith('-') &&
      labelRegex.test(label)
  );
};

/** Local-first Ingress host that resolves to loopback without a hosts-file entry. */
export const DEFAULT_LOCAL_INGRESS_HOST = 'localhost';

/** Example public domain used when an Ingress targets cloud hosting. */
export const DEFAULT_CLOUD_INGRESS_HOST = 'app.example.com';

/** Target environment for an Ingress resource. */
export type IngressEnvironment = 'local' | 'cloud';

/** Falls back to local mode for any unexpected value. */
export const normalizeIngressEnvironment = (value: unknown): IngressEnvironment =>
  value === 'cloud' ? 'cloud' : 'local';

/** Detects `localhost` and `*.localhost`, which already resolve to the local machine. */
export const isLocalhostHost = (host: string): boolean => {
  const candidate = host.trim().toLowerCase();
  return candidate === 'localhost' || candidate.endsWith('.localhost');
};

/** Normalizes an Ingress path to always start with a single leading slash. */
export const normalizeIngressPath = (rawPath: string): string => {
  const trimmed = rawPath.trim();
  if (!trimmed) return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};
