import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearVpaHistory,
  getVpaSamples,
  recordVpaSample,
} from '@/domain/k8s/vpaRecommendation';
import {
  loadVpaHistory,
  persistVpaHistory,
  scheduleVpaHistoryPersist,
} from '@/domain/k8s/vpaHistoryStorage';

type StoreMap = Map<string, unknown>;

/** Minimal in-memory IndexedDB fake covering only what vpaHistoryStorage uses. */
const createReadResultIndexedDb = (getAllResult: unknown) => {
  const makeRequest = () => ({
    result: undefined as unknown,
    onsuccess: undefined as (() => void) | undefined,
    onerror: undefined as (() => void) | undefined,
    onupgradeneeded: undefined as (() => void) | undefined,
  });
  const db = {
    objectStoreNames: { contains: () => true },
    close: () => {},
    transaction: () => {
      const store = {
        getAll: () => {
          const request = makeRequest();
          request.result = getAllResult;
          queueMicrotask(() => request.onsuccess?.());
          return request;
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
    vi.useRealTimers();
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

  it('resolves without throwing when opening IndexedDB fails', async () => {
    const makeRequest = () => ({
      result: undefined as unknown,
      onsuccess: undefined as (() => void) | undefined,
      onerror: undefined as (() => void) | undefined,
      onupgradeneeded: undefined as (() => void) | undefined,
    });
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request = makeRequest();
        queueMicrotask(() => request.onerror?.());
        return request;
      },
    });

    await expect(loadVpaHistory()).resolves.toBeUndefined();
    await expect(persistVpaHistory()).resolves.toBeUndefined();
  });

  const createTransactionFaultIdb = (fault: 'onerror' | 'onabort') => {
    const makeRequest = () => ({
      result: [] as unknown,
      onsuccess: undefined as (() => void) | undefined,
      onerror: undefined as (() => void) | undefined,
      onupgradeneeded: undefined as (() => void) | undefined,
    });
    const store = {
      getAll: () => {
        const request = makeRequest();
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
      put: () => makeRequest(),
      clear: () => makeRequest(),
    };
    const db = {
      objectStoreNames: { contains: () => true },
      close: () => {},
      transaction: () => {
        const tx = {
          oncomplete: undefined as (() => void) | undefined,
          onerror: undefined as (() => void) | undefined,
          onabort: undefined as (() => void) | undefined,
          objectStore: () => store,
        };
        setTimeout(() => tx[fault]?.(), 0);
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

  it.each(['onerror', 'onabort'] as const)(
    'settles load and persist when the transaction fires %s',
    async (fault) => {
      vi.stubGlobal('indexedDB', createTransactionFaultIdb(fault));

      await expect(loadVpaHistory()).resolves.toBeUndefined();
      await expect(persistVpaHistory()).resolves.toBeUndefined();
    }
  );

  it('persists sample history after the debounce delay when scheduled', async () => {
    vi.useFakeTimers();
    const idb = createFakeIndexedDb();
    const openSpy = vi.spyOn(idb, 'open');
    vi.stubGlobal('indexedDB', idb);

    recordVpaSample('dep-scheduled', { t: 2, cpuMilli: 200, memMiB: 256 });
    scheduleVpaHistoryPersist();
    scheduleVpaHistoryPersist();

    await vi.advanceTimersByTimeAsync(2000);

    expect(openSpy).toHaveBeenCalledTimes(1);
  });

  it('loads safely when getAll has no result and ignores malformed records', async () => {
    vi.stubGlobal('indexedDB', createReadResultIndexedDb(undefined));
    await expect(loadVpaHistory()).resolves.toBeUndefined();

    vi.stubGlobal('indexedDB', createReadResultIndexedDb([
      null,
      { workloadId: 'bad-samples', samples: null },
      { workloadId: 'dep-valid', samples: [{ t: 5, cpuMilli: 300, memMiB: 256 }] },
    ]));
    await expect(loadVpaHistory()).resolves.toBeUndefined();

    expect(getVpaSamples('dep-valid')).toEqual([{ t: 5, cpuMilli: 300, memMiB: 256 }]);
  });
});
