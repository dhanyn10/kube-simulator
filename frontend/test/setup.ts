// Test setup for Vitest / JSDOM environment
import { afterEach, vi } from 'vitest';
import { clearAllNodeRuntime } from '../src/domain/k8s/simulationRuntimeStore';

afterEach(() => {
  clearAllNodeRuntime();
});

// Node >= 22 exposes experimental Web Storage globals backed by
// `--localstorage-file`. Without that flag the accessor resolves to `undefined`,
// and because the globals already exist Vitest's jsdom environment does not
// replace them with jsdom's Storage. Install an in-memory Storage implementation
// so tests can use the standard browser storage APIs.
//
// The methods live on `Storage.prototype` (with per-instance backing maps) so
// tests that use `vi.spyOn(Storage.prototype, 'getItem')` keep working.
type StorageName = 'localStorage' | 'sessionStorage';

const storageBacking = new WeakMap<object, Map<string, string>>();

const getBacking = (target: object): Map<string, string> => {
  let items = storageBacking.get(target);
  if (!items) {
    items = new Map<string, string>();
    storageBacking.set(target, items);
  }
  return items;
};

const storagePrototype = (
  globalThis as typeof globalThis & { Storage?: { prototype: object } }
).Storage?.prototype;

if (storagePrototype) {
  Object.defineProperties(storagePrototype, {
    getItem: {
      configurable: true,
      writable: true,
      value(this: object, key: string): string | null {
        return getBacking(this).get(String(key)) ?? null;
      },
    },
    setItem: {
      configurable: true,
      writable: true,
      value(this: object, key: string, value: string): void {
        getBacking(this).set(String(key), String(value));
      },
    },
    removeItem: {
      configurable: true,
      writable: true,
      value(this: object, key: string): void {
        getBacking(this).delete(String(key));
      },
    },
    clear: {
      configurable: true,
      writable: true,
      value(this: object): void {
        getBacking(this).clear();
      },
    },
    key: {
      configurable: true,
      writable: true,
      value(this: object, index: number): string | null {
        return Array.from(getBacking(this).keys())[index] ?? null;
      },
    },
  });
}

const createStorage = (): object => {
  const storage = Object.create(storagePrototype ?? Object.prototype);
  Object.defineProperty(storage, 'length', {
    configurable: true,
    get: () => getBacking(storage).size,
  });
  return storage;
};

const installStorage = (name: StorageName): void => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  if (descriptor && 'value' in descriptor && descriptor.value) return;
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value: createStorage(),
  });
};

installStorage('localStorage');
installStorage('sessionStorage');

// Mock @wailsio/runtime in test environments to prevent side-effects from drag.js polling timers
vi.mock('@wailsio/runtime', () => ({
  Window: {
    Minimise: vi.fn().mockResolvedValue(undefined),
    ToggleMaximise: vi.fn().mockResolvedValue(undefined),
    Close: vi.fn().mockResolvedValue(undefined),
  },
  Application: {},
  Browser: {},
  Call: {
    ByID: vi.fn().mockResolvedValue(undefined),
  },
  Clipboard: {},
  Dialogs: {},
  Events: {
    On: vi.fn(),
    Emit: vi.fn(),
  },
  Flags: {},
  Screens: {},
  System: {},
  WML: {},
}));

// Suppress Wails v3 browser environment warning in test runner logs
const originalWarn = console.warn;
console.warn = (...args: any[]) => {
  if (typeof args[0] === 'string' && args[0].includes('Browser Environment Detected')) {
    return;
  }
  originalWarn(...args);
};

if (typeof window !== 'undefined') {
  if (typeof window.clearInterval !== 'function') {
    window.clearInterval = ((id: any) => globalThis.clearInterval(id)) as any;
  }
  if (typeof window.clearTimeout !== 'function') {
    window.clearTimeout = ((id: any) => globalThis.clearTimeout(id)) as any;
  }
  const ensureDataTransferTypes = (event: Event) => {
    const dt = (event as any).dataTransfer;
    if (dt && !Array.isArray(dt.types)) {
      dt.types = [];
    }
  };

  window.addEventListener('dragenter', ensureDataTransferTypes, true);
  window.addEventListener('dragover', ensureDataTransferTypes, true);
  window.addEventListener('dragleave', ensureDataTransferTypes, true);
  window.addEventListener('drop', ensureDataTransferTypes, true);
}
