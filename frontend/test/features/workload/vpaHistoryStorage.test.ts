import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearVpaHistory,
  getVpaSamples,
  recordVpaSample,
} from '@/features/workload/vpaRecommendation';
import {
  loadVpaHistory,
  persistVpaHistory,
  scheduleVpaHistoryPersist,
} from '@/features/workload/vpaHistoryStorage';

type StoreMap = Map<string, unknown>;

/** Minimal in-memory IndexedDB fake covering only what vpaHistoryStorage uses. */
const createFakeIndexedDb = () => {
  const stores = new Map<string, StoreMap>();
  const ensureStore = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name)!;
  };

  const makeRequest = () => ({
    result: undefined as unknown,
    onsuccess: undefined as (() => void) | undefined,
    onerror: undefined as (() => void) | undefined,
    onupgradeneeded: undefined as (() => void) | undefined,
  });

  const db = {
    objectStoreNames: { contains: (name: string) => stores.has(name) },
    createObjectStore: (name: string) => {
      ensureStore(name);
      return {};
    },
    close: () => {},
    transaction: (name: string) => {
      const data = ensureStore(name);
      const store = {
        getAll: () => {
          const request = makeRequest();
          request.result = [...data.values()];
          queueMicrotask(() => request.onsuccess?.());
          return request;
        },
        put: (value: { workloadId: string }) => {
          data.set(value.workloadId, value);
          const request = makeRequest();
          request.result = value;
          queueMicrotask(() => request.onsuccess?.());
          return request;
        },
        clear: () => {
          data.clear();
          return makeRequest();
        },
      };
      const tx = {
        oncomplete: undefined as (() => void) | undefined,
        onerror: undefined as (() => void) | undefined,
        onabort: undefined as (() => void) | undefined,
        objectStore: () => store,
      };
      setTimeout(() => tx.oncomplete?.(), 0);
      return tx;
    },
  };

  return {
    open: () => {
      const request = makeRequest();
      queueMicrotask(() => {
        request.result = db;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
};

describe('vpaHistoryStorage', () => {
  beforeEach(() => {
    clearVpaHistory();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearVpaHistory();
  });

  it('is a safe no-op when indexedDB is unavailable', async () => {
    vi.stubGlobal('indexedDB', undefined);

    await expect(loadVpaHistory()).resolves.toBeUndefined();
    await expect(persistVpaHistory()).resolves.toBeUndefined();
    expect(() => scheduleVpaHistoryPersist()).not.toThrow();
  });

  it('persists and reloads sample history through IndexedDB', async () => {
    vi.stubGlobal('indexedDB', createFakeIndexedDb());

    recordVpaSample('dep-1', { t: 1, cpuMilli: 100, memMiB: 128 });
    await persistVpaHistory();

    clearVpaHistory();
    expect(getVpaSamples('dep-1')).toHaveLength(0);

    await loadVpaHistory();
    expect(getVpaSamples('dep-1')).toHaveLength(1);
    expect(getVpaSamples('dep-1')[0]).toEqual({ t: 1, cpuMilli: 100, memMiB: 128 });
  });
});
