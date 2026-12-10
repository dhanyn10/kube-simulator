/**
 * Optional IndexedDB persistence for the in-memory VPA sample history.
 *
 * The simulation lives in the frontend, so IndexedDB (a browser NoSQL store) is
 * sufficient; no Go backend is involved. When `indexedDB` is unavailable (tests,
 * unsupported webviews) every function degrades to a no-op.
 */

import { hydrateVpaHistory, serializeVpaHistory, type VpaSample } from './vpaRecommendation';

const DB_NAME = 'kube_simulator_vpa_history';
const STORE_NAME = 'series';
const PERSIST_DEBOUNCE_MS = 2000;

interface VpaSeriesRecord {
  workloadId: string;
  samples: VpaSample[];
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

const getIndexedDb = (): IDBFactory | null => {
  const idb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  return idb ?? null;
};

const openDatabase = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    const idb = getIndexedDb();
    if (!idb) {
      resolve(null);
      return;
    }
    const request = idb.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'workloadId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });

/** Loads persisted history and hydrates the in-memory store. */
export const loadVpaHistory = async (): Promise<void> => {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => {
      const records = (request.result ?? []) as VpaSeriesRecord[];
      const merged: Record<string, VpaSample[]> = {};
      for (const record of records) {
        if (record?.workloadId && Array.isArray(record.samples)) {
          merged[record.workloadId] = record.samples;
        }
      }
      hydrateVpaHistory(merged);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });

  db.close();
};

/** Writes the whole in-memory history to IndexedDB. */
export const persistVpaHistory = async (): Promise<void> => {
  const db = await openDatabase();
  if (!db) return;

  const serialized = serializeVpaHistory();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const [workloadId, samples] of Object.entries(serialized)) {
      store.put({ workloadId, samples } satisfies VpaSeriesRecord);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });

  db.close();
};

/** Debounced persistence trigger, safe to call on every recorded sample. */
export const scheduleVpaHistoryPersist = (): void => {
  if (!getIndexedDb() || persistTimer !== null) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void persistVpaHistory();
  }, PERSIST_DEBOUNCE_MS);
};
