const TRANSIENT_LOCAL_STORAGE_PREFIXES = ['gfn_program_notif_acks_'];

export interface ClearAppCacheOptions {
  unregisterServiceWorkers?: boolean;
  clearSessionStorage?: boolean;
  clearTransientLocalStorage?: boolean;
  reloadIfOnline?: boolean;
}

export async function clearAppCache(
  options?: ClearAppCacheOptions
): Promise<void> {
  if (typeof window === 'undefined') return;

  const {
    unregisterServiceWorkers = true,
    clearSessionStorage = true,
    clearTransientLocalStorage = true,
    reloadIfOnline = false,
  } = options ?? {};

  try {
    if (clearSessionStorage) {
      window.sessionStorage.clear();
    } else {
      window.sessionStorage.removeItem('gfn-sw-reloaded');
    }
  } catch {
    // Ignore storage access errors in private mode
  }

  if (clearTransientLocalStorage) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (
          key &&
          TRANSIENT_LOCAL_STORAGE_PREFIXES.some((prefix) =>
            key.startsWith(prefix)
          )
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => window.localStorage.removeItem(key));
    } catch {
      // Ignore storage access errors
    }
  }

  if (unregisterServiceWorkers) {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map(async (reg) => {
            try {
              await reg.update();
            } catch {
              // Ignore update error before unregister
            }
            return reg.unregister().catch(() => false);
          })
        );
      }
    } catch {
      // Ignore service worker errors
    }
  }

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map((k) => window.caches.delete(k).catch(() => false))
      );
    }
  } catch {
    // Ignore Cache Storage errors
  }

  if (
    reloadIfOnline &&
    (typeof navigator === 'undefined' || navigator.onLine !== false)
  ) {
    window.location.reload();
  }
}

export async function forceRefreshAppCache(): Promise<void> {
  await clearAppCache({
    unregisterServiceWorkers: true,
    clearSessionStorage: false,
    clearTransientLocalStorage: false,
    reloadIfOnline: false,
  });
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
