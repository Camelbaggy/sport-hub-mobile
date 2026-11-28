import {
  getStorageString,
  setStorageString,
  deleteStorageKey,
  getStorageJSON,
  setStorageJSON,
  mmkvStorageAdapter,
} from '../store/mmkv';

describe('MMKV & Storage Utilities', () => {
  beforeEach(() => {
    deleteStorageKey('test-str');
    deleteStorageKey('test-json');
    deleteStorageKey('adapter-key');
  });

  test('setStorageString / getStorageString / deleteStorageKey', () => {
    expect(getStorageString('test-str')).toBeUndefined();
    
    setStorageString('test-str', 'hello-world');
    expect(getStorageString('test-str')).toBe('hello-world');

    deleteStorageKey('test-str');
    expect(getStorageString('test-str')).toBeUndefined();
  });

  test('setStorageJSON / getStorageJSON with fallback on missing or corrupt JSON', () => {
    const fallback = { foo: 'bar' };
    expect(getStorageJSON('test-json', fallback)).toEqual(fallback);

    setStorageJSON('test-json', { foo: 'baz', count: 42 });
    expect(getStorageJSON('test-json', fallback)).toEqual({ foo: 'baz', count: 42 });

    // Corrupt JSON test
    setStorageString('test-json', '{ invalid-json');
    expect(getStorageJSON('test-json', fallback)).toEqual(fallback);
  });

  test('mmkvStorageAdapter implementation', () => {
    expect(mmkvStorageAdapter.getItem('adapter-key')).toBeNull();

    mmkvStorageAdapter.setItem('adapter-key', 'adapter-value');
    expect(mmkvStorageAdapter.getItem('adapter-key')).toBe('adapter-value');

    mmkvStorageAdapter.removeItem('adapter-key');
    expect(mmkvStorageAdapter.getItem('adapter-key')).toBeNull();
  });
});
