let cachedOffsetMs = 0;
let syncPromise: Promise<number> | null = null;
let synced = false;

/**
 * Fetches server UTC time once from /api/xp/meta to keep IST date/week/month
 * calculations aligned with Firestore server timestamps even if a user's
 * local system clock is skewed.
 */
export function syncServerTime(): Promise<number> {
  if (synced) {
    return Promise.resolve(cachedOffsetMs);
  }
  if (syncPromise) {
    return syncPromise;
  }

  syncPromise = fetch('/api/xp/meta', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { serverTimeIso?: string } | null) => {
      if (data?.serverTimeIso) {
        const parsed = Date.parse(data.serverTimeIso);
        if (!Number.isNaN(parsed)) {
          cachedOffsetMs = parsed - Date.now();
        }
      }
      synced = true;
      return cachedOffsetMs;
    })
    .catch(() => {
      synced = true;
      return cachedOffsetMs;
    })
    .finally(() => {
      syncPromise = null;
    });

  return syncPromise;
}

export function getSyncedNow(): Date {
  return new Date(Date.now() + cachedOffsetMs);
}
