const store = new Map<string, unknown>();

export const queryCache = {
  get<T>(key: string): T | undefined {
    return store.get(key) as T | undefined;
  },

  set<T>(key: string, value: T): void {
    store.set(key, value);
  },

  update<T>(key: string, updater: (prev: T | undefined) => T): T {
    const next = updater(store.get(key) as T | undefined);
    store.set(key, next);
    return next;
  },

  invalidate(key: string): void {
    store.delete(key);
  },

  invalidatePrefix(prefix: string): void {
    for (const key of Array.from(store.keys())) {
      if (key.startsWith(prefix)) {
        store.delete(key);
      }
    }
  },

  clear(): void {
    store.clear();
  },
};
