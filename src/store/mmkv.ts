import type { MMKV as MMKVInstance } from 'react-native-mmkv';

interface StorageBackend {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  delete: (key: string) => void;
}

const memoryStorage = new Map<string, string>();

const memoryBackend: StorageBackend = {
  getString: (key: string) => memoryStorage.get(key),
  set: (key: string, value: string) => {
    memoryStorage.set(key, value);
  },
  delete: (key: string) => {
    memoryStorage.delete(key);
  },
};

function createMMKVInstance(): MMKVInstance | null {
  try {
    // Load dynamically so Node/Jest environments without react-native mocks fall back cleanly.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mmkvModule = require('react-native-mmkv') as {
      MMKV?: new (configuration?: { id: string }) => MMKVInstance;
    };

    if (typeof mmkvModule.MMKV !== 'function') {
      return null;
    }

    const instance = new mmkvModule.MMKV({ id: 'sport-hub-storage' });
    // Probe storage access (e.g. Web SSR throws when accessing localStorage without DOM).
    instance.contains('__sporthub_probe__');
    return instance;
  } catch {
    return null;
  }
}

const mmkvInstance: MMKVInstance | null = createMMKVInstance();

function getBackend(): StorageBackend {
  return mmkvInstance ?? memoryBackend;
}

export function getStorageString(key: string): string | undefined {
  try {
    return getBackend().getString(key);
  } catch {
    return memoryStorage.get(key);
  }
}

export function setStorageString(key: string, value: string): void {
  try {
    getBackend().set(key, value);
  } catch {
    memoryStorage.set(key, value);
  }
}

export function getStorageJSON<T>(key: string, fallback: T): T {
  const raw = getStorageString(key);
  if (raw === undefined || raw === '') {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setStorageJSON<T>(key: string, value: T): void {
  try {
    const serialized = JSON.stringify(value);
    if (serialized !== undefined) {
      setStorageString(key, serialized);
    }
  } catch {
    // Ignore non-serializable payloads
  }
}

export function deleteStorageKey(key: string): void {
  try {
    getBackend().delete(key);
  } catch {
    memoryStorage.delete(key);
  }
}

export interface SyncStorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export const mmkvStorageAdapter: SyncStorageAdapter = {
  getItem: (key: string): string | null => {
    return getStorageString(key) ?? null;
  },
  setItem: (key: string, value: string): void => {
    setStorageString(key, value);
  },
  removeItem: (key: string): void => {
    deleteStorageKey(key);
  },
};
