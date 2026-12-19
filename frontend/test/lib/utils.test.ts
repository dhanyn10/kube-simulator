import { describe, it, expect, vi } from 'vitest';
import { isValidRfc1123Host, isLocalhostHost, DEFAULT_LOCAL_INGRESS_HOST, parseCPU, parseMemory, formatCPU, formatMemory, getAbsPos, randomId, validateResourceLimits, getPodQoSClass, generateYaml, cn, classNames, trimDashes, sanitizeSlug, cleanProjectName, generateRandomHash, formatPodName, parsePodHashFromLabel, resolvePodHash, buildPodLabel, beautifyYaml, toWindowsDisplayPath } from '@/lib/utils';

describe('utils', () => {
  describe('trimDashes', () => {
    it('trims leading and trailing dashes from strings', () => {
      expect(trimDashes('---hello-world---')).toBe('hello-world');
      expect(trimDashes('-test-')).toBe('test');
      expect(trimDashes('---')).toBe('');
      expect(trimDashes('no-dashes')).toBe('no-dashes');
    });
  });

  describe('sanitizeSlug', () => {
    it('sanitizes input string into a clean slug according to RFC 1123', () => {
      expect(sanitizeSlug('Hello World!!')).toBe('hello-world');
      expect(sanitizeSlug('MyPod')).toBe('mypod');
      expect(sanitizeSlug('my_service')).toBe('my-service');
      expect(sanitizeSlug('-pod-a')).toBe('pod-a');
      expect(sanitizeSlug('pod-')).toBe('pod');
      expect(sanitizeSlug('   my___test--app   ')).toBe('my-test-app');
      expect(sanitizeSlug('Pod Name @ 123')).toBe('pod-name-123');
      expect(sanitizeSlug('!@#$%')).toBe('');
    });

    it('enforces maximum length of 63 characters without trailing hyphen', () => {
      const longInput = 'a'.repeat(70);
      const result = sanitizeSlug(longInput);
      expect(result).toHaveLength(63);
      expect(result).toBe('a'.repeat(63));

      const longWithTrailingDashAt63 = 'a'.repeat(62) + '_b_c_d_e';
      const result2 = sanitizeSlug(longWithTrailingDashAt63);
      expect(result2.length).toBeLessThanOrEqual(63);
      expect(result2.endsWith('-')).toBe(false);
    });
  });

  describe('cleanProjectName', () => {
    it('cleans project and scenario names correctly', () => {
      expect(cleanProjectName('Scenario: Basic Deployment')).toBe('scenario-basic-deployment');
      expect(cleanProjectName('scenario:   My  App!!!')).toBe('scenario-my-app');
      expect(cleanProjectName('My Custom Project')).toBe('my-custom-project');
    });
  });
  describe('isValidRfc1123Host', () => {
    it('validates compliant RFC 1123 DNS subdomains correctly', () => {
      expect(isValidRfc1123Host('example.local')).toBe(true);
      expect(isValidRfc1123Host('app.example.com')).toBe(true);
      expect(isValidRfc1123Host('localhost')).toBe(true);
      expect(isValidRfc1123Host('api-v1.prod.k8s.io')).toBe(true);

      // Invalid patterns
      expect(isValidRfc1123Host('')).toBe(false);
      expect(isValidRfc1123Host('api.')).toBe(false);
      expect(isValidRfc1123Host('.api')).toBe(false);
      expect(isValidRfc1123Host('-invalid.com')).toBe(false);
      expect(isValidRfc1123Host('invalid-.com')).toBe(false);
      expect(isValidRfc1123Host('http://app.com')).toBe(false);
      expect(isValidRfc1123Host('app..com')).toBe(false);
      expect(isValidRfc1123Host('UPPERCASE.COM')).toBe(false);
      expect(isValidRfc1123Host('a'.repeat(254))).toBe(false);
    });
  });

  describe('isLocalhostHost', () => {
    it('detects localhost and *.localhost without treating other domains as local', () => {
      expect(DEFAULT_LOCAL_INGRESS_HOST).toBe('localhost');
      expect(isLocalhostHost('localhost')).toBe(true);
      expect(isLocalhostHost('app.localhost')).toBe(true);
      expect(isLocalhostHost(' APP.LOCALHOST ')).toBe(true);
      expect(isLocalhostHost('app.example.local')).toBe(false);
      expect(isLocalhostHost('app.example.com')).toBe(false);
    });
  });

  describe('generateRandomHash', () => {
    it('generates a random alphanumeric hash of default or specified length', () => {
      const hash1 = generateRandomHash();
      expect(hash1).toHaveLength(5);
      expect(hash1).toMatch(/^[a-z0-9]{5}$/);

      const hash2 = generateRandomHash(8);
      expect(hash2).toHaveLength(8);
      expect(hash2).toMatch(/^[a-z0-9]{8}$/);
    });
  });

  describe('formatPodName', () => {
    it('formats pod names with base, rsHash, and suffix correctly', () => {
      expect(formatPodName('nginx', '68b6d779c5', 'x8k2p', 2)).toBe('nginx-68b6d779c5-x8k2p');
      expect(formatPodName('web-app', undefined, 'abc12', 5)).toBe('web-app-abc12');
      expect(formatPodName('api')).toBe('api');
      expect(formatPodName('', '68b6d779c5', 'x8k2p', 2)).toBe('pod-68b6d779c5-x8k2p');
    });

    it('omits pod hash and suffix when totalReplicas is 1 or 0', () => {
      expect(formatPodName('nginx', '68b6d779c5', 'x8k2p', 1)).toBe('nginx');
      expect(formatPodName('nginx', '68b6d779c5', 'x8k2p', 0)).toBe('nginx');
    });
  });

  describe('classNames', () => {
    it('merges tailwind classes', () => {
      expect(classNames('bg-red-500', 'p-4')).toBe('bg-red-500 p-4');
      expect(classNames('p-2', 'p-4')).toBe('p-4'); // tailwind-merge in action
    });

    it('cn remains a transition alias of classNames', () => {
      expect(cn).toBe(classNames);
    });
  });

  describe('getAbsPos', () => {
    it('calculates absolute position for nested nodes', () => {
        const nodes = [
            { id: 'n1', position: { x: 10, y: 20 } },
            { id: 'n2', position: { x: 5, y: 5 }, parentId: 'n1' }
        ];
        expect(getAbsPos('n2', nodes)).toEqual({ x: 15, y: 25 });
        expect(getAbsPos('non-existent', nodes)).toEqual({ x: 0, y: 0 });
    });
  });

  describe('randomId and safeRandom fallback', () => {
      it('generates prefixed id and handles safeRandom fallback when crypto is absent', () => {
          expect(randomId('test')).toContain('test-');
          expect(randomId()).toBeDefined();

          const origCrypto = globalThis.crypto;
          try {
            // @ts-ignore
            delete globalThis.crypto;
            expect(randomId('fallback')).toContain('fallback-');
          } finally {
            globalThis.crypto = origCrypto;
          }
      });
  });

  describe('parseCPU', () => {
    it('parses milliCPU', () => {
      expect(parseCPU('500m')).toBe(500);
      expect(parseCPU('invalidm')).toBe(500);
    });
    it('parses Cores', () => {
      expect(parseCPU('1')).toBe(1000);
      expect(parseCPU(2)).toBe(2);
    });
    it('handles defaults', () => {
      expect(parseCPU(undefined)).toBe(500);
      expect(parseCPU('')).toBe(500);
      // @ts-ignore
      expect(parseCPU(null)).toBe(500);
      expect(parseCPU('invalid')).toBe(500);
    });
  });

  describe('parseMemory', () => {
    it('parses Mi', () => {
      expect(parseMemory('512Mi')).toBe(512);
      expect(parseMemory('invalidMi')).toBe(512);
    });
    it('parses Gi', () => {
      expect(parseMemory('1Gi')).toBe(1024);
      expect(parseMemory('invalidGi')).toBe(512);
    });
    it('parses raw numbers as Mi', () => {
        expect(parseMemory('256')).toBe(256);
        expect(parseMemory(1024)).toBe(1024);
    });
    it('handles defaults', () => {
      expect(parseMemory('')).toBe(512);
      expect(parseMemory(undefined)).toBe(512);
      // @ts-ignore
      expect(parseMemory(null)).toBe(512);
      expect(parseMemory('invalid')).toBe(512);
    });
  });

  describe('formatters', () => {
    it('formats CPU correctly', () => {
      expect(formatCPU(1000)).toBe('1.0 Core');
      expect(formatCPU(500)).toBe('500m');
    });
    it('formats Memory correctly', () => {
      expect(formatMemory(1024)).toBe('1.0 Gi');
      expect(formatMemory(512)).toBe('512 Mi');
    });
  });

  describe('validateResourceLimits', () => {
      it('detects errors when limits < requests', () => {
          const data = { cpuRequest: '500m', cpuLimit: '200m', memoryRequest: '1Gi', memoryLimit: '512Mi' };
          const res = validateResourceLimits(data);
          expect(res.isCpuError).toBe(true);
          expect(res.isMemError).toBe(true);
          expect(res.hasError).toBe(true);
      });
  describe('getPodQoSClass', () => {
    it('returns BestEffort when neither requests nor limits are specified', () => {
      expect(getPodQoSClass({})).toBe('BestEffort');
      expect(getPodQoSClass({ cpuRequest: '', cpuLimit: '', memoryRequest: '', memoryLimit: '' })).toBe('BestEffort');
    });

    it('returns Guaranteed when both limits are set and requests match limits or are omitted', () => {
      expect(getPodQoSClass({
        cpuRequest: '500m',
        cpuLimit: '500m',
        memoryRequest: '256Mi',
        memoryLimit: '256Mi',
      })).toBe('Guaranteed');

      expect(getPodQoSClass({
        cpuLimit: '1000m',
        memoryLimit: '512Mi',
      })).toBe('Guaranteed');
    });

    it('returns Burstable when limits/requests are partial or do not match', () => {
      expect(getPodQoSClass({ cpuRequest: '500m', memoryRequest: '256Mi' })).toBe('Burstable');

      expect(getPodQoSClass({
        cpuRequest: '250m',
        cpuLimit: '500m',
        memoryRequest: '256Mi',
        memoryLimit: '512Mi',
      })).toBe('Burstable');

      expect(getPodQoSClass({ cpuLimit: '500m' })).toBe('Burstable');
    });
  });

      it('returns no error for valid limits', () => {
          const data = { cpuRequest: '200m', cpuLimit: '500m' };
          const res = validateResourceLimits(data);
          expect(res.hasError).toBe(false);
      });
  });

  describe('generateYaml', () => {
    it('generates Kubernetes YAML manifests client-side when backend is absent', async () => {
      const mockNode = {
        id: 'pod-1',
        type: 'Pod',
        data: { label: 'my-pod', namespace: 'default' },
        position: { x: 0, y: 0 }
      };
      const result = await generateYaml([mockNode], []);
      expect(result).toContain('kind: Pod');
      expect(result).toContain('name: my-pod');
    });

    it('returns empty string for empty canvas', async () => {
      const result = await generateYaml([], []);
      expect(result).toBe('');
    });

    it('consistently uses client-side manifestGenerator as single source of truth without backend IPC round-trips', async () => {
      const mockGenerateYaml = vi.fn().mockResolvedValue('unexpected-backend-output');
      (globalThis as any).go = {
        main: { App: { GenerateYaml: mockGenerateYaml } }
      };
      try {
        const mockNode = {
          id: 'svc-1',
          type: 'Service',
          data: { label: 'my-svc', namespace: 'default' },
          position: { x: 0, y: 0 }
        };
        const result = await generateYaml([mockNode], []);
        expect(result).toContain('kind: Service');
        expect(result).toContain('name: my-svc');
        expect(mockGenerateYaml).not.toHaveBeenCalled();
      } finally {
        delete (globalThis as any).go;
      }
    });
  });

  describe('beautifyYaml', () => {
    it('returns empty string for empty or whitespace-only inputs', () => {
      expect(beautifyYaml('')).toBe('');
      expect(beautifyYaml('   \n  ')).toBe('');
      expect(beautifyYaml(null as any)).toBe('');
      expect(beautifyYaml(undefined as any)).toBe('');
    });

    it('formats raw JSON single object and array into clean Kubernetes YAML', () => {
      const singleJson = JSON.stringify({ apiVersion: 'v1', kind: 'Pod', metadata: { name: 'my-pod' } });
      const singleResult = beautifyYaml(singleJson);
      expect(singleResult).toContain('apiVersion: v1');
      expect(singleResult).toContain('kind: Pod');
      expect(singleResult).toContain('name: my-pod');

      const arrayJson = JSON.stringify([
        { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'cm1' } },
        { apiVersion: 'v1', kind: 'Secret', metadata: { name: 'sec1' } }
      ]);
      const arrayResult = beautifyYaml(arrayJson);
      expect(arrayResult).toContain('kind: ConfigMap');
      expect(arrayResult).toContain('kind: Secret');
      expect(arrayResult).toContain('---');
    });

    it('formats and normalizes multi-document YAML with standard indentation', () => {
      const rawYaml = 'apiVersion: v1\nkind: Service\nmetadata:\n  name: svc\n---\napiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: dep';
      const result = beautifyYaml(rawYaml);
      expect(result).toContain('apiVersion: v1');
      expect(result).toContain('kind: Service');
      expect(result).toContain('kind: Deployment');
      expect(result).toContain('---');
    });

    it('gracefully falls back to trimmed string on invalid YAML syntax', () => {
      const invalidYaml = 'invalid: [unclosed';
      expect(beautifyYaml(invalidYaml)).toBe('invalid: [unclosed');
    });
  });

  describe('toWindowsDisplayPath', () => {
    it('converts forward-slashed paths into Windows backslashed paths without using String.raw or escape backslashes', () => {
      const result = toWindowsDisplayPath('C:/Windows/System32/drivers/etc/hosts');
      const expected = ['C:', 'Windows', 'System32', 'drivers', 'etc', 'hosts'].join(String.fromCodePoint(92));
      expect(result).toBe(expected);
    });

    it('joins multiple path segments with Windows backslashes', () => {
      const result = toWindowsDisplayPath('C:', 'Program Files', 'Docker');
      const expected = ['C:', 'Program Files', 'Docker'].join(String.fromCodePoint(92));
      expect(result).toBe(expected);
    });

    it('handles single segment with no slashes by returning it unchanged', () => {
      expect(toWindowsDisplayPath('hosts')).toBe('hosts');
    });
  });

  describe('pod label helpers', () => {
    it('parses pod hash from labels with or without replica suffix', () => {
      expect(parsePodHashFromLabel()).toBe('');
      expect(parsePodHashFromLabel('')).toBe('');
      expect(parsePodHashFromLabel('mybase-abc12')).toBe('abc12');
      expect(parsePodHashFromLabel('mybase-abc12-x9y8z')).toBe('abc12');
      expect(parsePodHashFromLabel('mybase-abc12-xyz34', 'xyz34')).toBe('abc12');
      expect(parsePodHashFromLabel('mybase-abc12-xyz34')).toBe('abc12');
      expect(parsePodHashFromLabel('my-app-abc12')).toBe('abc12');
      expect(parsePodHashFromLabel('my-app-')).toBe('');
      expect(parsePodHashFromLabel('my-app')).toBe('');
    });

    it('resolves pod hash for workloads and falls back to a random hash', () => {
      expect(resolvePodHash({ podHash: 'explicit' }, true)).toBe('');
      expect(resolvePodHash({ podHash: 'explicit' }, false)).toBe('explicit');
      expect(resolvePodHash({ label: 'mybase-abc12-xyz34', replicaSuffix: 'xyz34' }, false)).toBe('abc12');

      const generated = resolvePodHash({ label: 'no-hash-here' }, false);
      expect(generated).toMatch(/^[a-z0-9]{5}$/);
    });

    it('builds pod labels from base, hash, and replica suffix', () => {
      expect(buildPodLabel('mybase', 'abc12', 'xyz34')).toBe('mybase-abc12-xyz34');
      expect(buildPodLabel('My Base', 'abc12', 'xyz34')).toBe('my-base-abc12-xyz34');
      expect(buildPodLabel('mybase', 'abc12')).toBe('mybase-abc12');
    });
  });
});
