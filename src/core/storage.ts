/** localStorage wrapper that never throws (private mode, quota, SSR/tests). */
export interface KeyValueStore {
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
}

export function createStore(prefix = 'tlf:'): KeyValueStore {
  const ls = typeof localStorage !== 'undefined' ? localStorage : null;
  return {
    get<T>(key: string, fallback: T): T {
      try {
        const raw = ls?.getItem(prefix + key);
        return raw == null ? fallback : (JSON.parse(raw) as T);
      } catch {
        return fallback;
      }
    },
    set(key: string, value: unknown) {
      try {
        ls?.setItem(prefix + key, JSON.stringify(value));
      } catch {
        /* ignore */
      }
    },
  };
}

export function createMemoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    get: <T>(k: string, f: T) => (m.has(k) ? (JSON.parse(m.get(k)!) as T) : f),
    set: (k, v) => void m.set(k, JSON.stringify(v)),
  };
}
