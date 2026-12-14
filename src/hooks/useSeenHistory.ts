import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useSlang } from '../context/SlangContext';
import { MAX_SEEN_HISTORY, pruneSeenIds } from '../lib/feedLogic';
import { db } from '../lib/firebase';

const GUEST_STORAGE_KEY = 'slangur_seen_slang_v1';
const USER_STORAGE_PREFIX = 'slangur_seen_slang_u_';
const CLOUD_SYNC_DEBOUNCE_MS = 4500;

function readLocalSeen(storageKey: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return pruneSeenIds(
      [],
      parsed.filter((item): item is string => typeof item === 'string'),
      MAX_SEEN_HISTORY
    );
  } catch {
    return [];
  }
}

function writeLocalSeen(storageKey: string, ids: string[]): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ids.slice(-MAX_SEEN_HISTORY)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Tracks slang IDs actually viewed in the viewport so the For You feed avoids
 * repeatedly surfacing previously seen slangs while unseen items exist.
 *
 * - Never mutates `/slang/{slangId}` documents.
 * - Never awards XP for viewing or scrolling.
 * - Uses bounded localStorage (max 200 IDs) + a single debounced user-scoped
 *   Firestore doc `/profiles/{uid}/feedState/seen` for signed-in cross-device sync.
 */
export function useSeenHistory() {
  const { authReady, firebaseUser } = useSlang();
  const uid = firebaseUser?.uid ?? null;
  const storageKey = uid ? `${USER_STORAGE_PREFIX}${uid}` : GUEST_STORAGE_KEY;

  const [seenList, setSeenList] = useState<string[]>(() => readLocalSeen(storageKey));
  const seenListRef = useRef<string[]>(seenList);
  seenListRef.current = seenList;

  const dirtyRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const loadedUidRef = useRef<string | null>(null);

  // Switch local cache cleanly when auth user changes + hydrate once from Firestore
  useEffect(() => {
    const localIds = readLocalSeen(storageKey);
    setSeenList(localIds);
    seenListRef.current = localIds;

    if (!authReady || !uid || !firebaseUser?.emailVerified) {
      loadedUidRef.current = null;
      return;
    }

    if (loadedUidRef.current === uid) return;
    loadedUidRef.current = uid;
    let cancelled = false;

    getDoc(doc(db, 'profiles', uid, 'feedState', 'seen'))
      .then((snap) => {
        if (cancelled) return;
        const cloudIds = snap.exists() && Array.isArray(snap.data().seenIds)
          ? (snap.data().seenIds as unknown[]).filter((v): v is string => typeof v === 'string')
          : [];
        const merged = pruneSeenIds(cloudIds, seenListRef.current, MAX_SEEN_HISTORY);
        setSeenList(merged);
        seenListRef.current = merged;
        writeLocalSeen(storageKey, merged);
      })
      .catch(() => {
        // Non-fatal: localStorage history still works seamlessly
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, firebaseUser?.emailVerified, storageKey]);

  const flushCloudSync = useCallback(() => {
    if (!uid || !firebaseUser?.emailVerified || !dirtyRef.current) return;
    dirtyRef.current = false;
    const payload = seenListRef.current.slice(-MAX_SEEN_HISTORY);
    void setDoc(doc(db, 'profiles', uid, 'feedState', 'seen'), {
      uid,
      seenIds: payload,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Non-fatal: local cache remains intact
    });
  }, [uid, firebaseUser?.emailVerified]);

  // Flush any pending seen IDs on unmount
  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      flushCloudSync();
    };
  }, [flushCloudSync]);

  const markSeen = useCallback(
    (slangId: string) => {
      const cleanId = slangId.trim();
      if (!cleanId) return;
      if (seenListRef.current.includes(cleanId)) return;

      const next = pruneSeenIds(seenListRef.current, [cleanId], MAX_SEEN_HISTORY);
      seenListRef.current = next;
      setSeenList(next);
      writeLocalSeen(storageKey, next);

      if (uid && firebaseUser?.emailVerified) {
        dirtyRef.current = true;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
        }
        syncTimerRef.current = window.setTimeout(() => {
          syncTimerRef.current = null;
          flushCloudSync();
        }, CLOUD_SYNC_DEBOUNCE_MS);
      }
    },
    [storageKey, uid, firebaseUser?.emailVerified, flushCloudSync]
  );

  const seenSet = useMemo(() => new Set(seenList), [seenList]);

  return {
    seenList,
    seenSet,
    markSeen,
  };
}
