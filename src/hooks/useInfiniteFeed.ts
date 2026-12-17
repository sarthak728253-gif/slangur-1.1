import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  startAfter,
} from 'firebase/firestore';
import { toIsoDate, useSlang } from '../context/SlangContext';
import { SEED_SLANG_ENTRIES } from '../data/seedData';
import {
  FEED_PAGE_SIZE,
  FeedTab,
  mergeUniqueEntries,
  partitionUnseenAndSeen,
  rankFeedEntries,
} from '../lib/feedLogic';
import { db } from '../lib/firebase';
import { SlangCategory, SlangEntry } from '../types/slang';

interface TabFeedState {
  rawItems: SlangEntry[];
  lastCloudDoc: QueryDocumentSnapshot<DocumentData> | null;
  cloudExhausted: boolean;
  editorialOffset: number;
  initialized: boolean;
  loadingInitial: boolean;
  loadingMore: boolean;
  error: string | null;
  sessionSeed: string;
  /** Snapshot of seen IDs taken when this tab loaded/refreshed so visible cards never vanish mid-read. */
  seenSnapshot: Set<string>;
}

function createInitialTabState(seenSet: ReadonlySet<string>): TabFeedState {
  return {
    rawItems: [],
    lastCloudDoc: null,
    cloudExhausted: false,
    editorialOffset: 0,
    initialized: false,
    loadingInitial: false,
    loadingMore: false,
    error: null,
    sessionSeed: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    seenSnapshot: new Set(seenSet),
  };
}

function mapCloudSlangDoc(snap: QueryDocumentSnapshot<DocumentData>): SlangEntry {
  const d = snap.data();
  return {
    id: snap.id,
    slug: String(d.slug ?? snap.id),
    term: String(d.term ?? ''),
    definition: String(d.definition ?? ''),
    example: d.example ? String(d.example) : undefined,
    category: d.category as SlangCategory,
    creatorUid: d.creatorUid ? String(d.creatorUid) : undefined,
    creatorUsername: String(d.creatorUsername ?? 'member'),
    createdAt: toIsoDate(d.createdAt),
    imageUrl: d.imageUrl ? String(d.imageUrl) : undefined,
    imageCaption: d.imageCaption ? String(d.imageCaption) : undefined,
    score: typeof d.score === 'number' ? d.score : 0,
    uniqueRaisesCount: typeof d.uniqueRaisesCount === 'number' ? d.uniqueRaisesCount : 0,
    commentsCount: typeof d.commentsCount === 'number' ? d.commentsCount : 0,
    sharesCount: typeof d.sharesCount === 'number' ? d.sharesCount : 0,
    lastEngagementAt: d.lastEngagementAt ? toIsoDate(d.lastEngagementAt) : undefined,
    accentColor: (d.accentColor as SlangEntry['accentColor']) ?? 'pink',
    isCloud: true,
  };
}

/**
 * True cursor-based infinite feed controller for Slangur Home tabs:
 * For You (default), Trending, and Latest.
 *
 * - Paginates Firestore `/slang` using `orderBy('createdAt', 'desc')`, `limit(PAGE_SIZE)`, and `startAfter(lastDoc)`.
 * - Maintains independent state, cursors, loading, and errors per tab.
 * - Prevents duplicate concurrent requests via an in-flight lock ref.
 * - Smoothly merges paginated inaugural editorial entries after cloud pages finish.
 */
export function useInfiniteFeed(activeTab: FeedTab, seenSet: ReadonlySet<string>) {
  const { cloudEntries, currentUserVotes, followingUids, feedVersion, registerCloudEntries } =
    useSlang();

  const [tabs, setTabs] = useState<Record<FeedTab, TabFeedState>>(() => ({
    'for-you': createInitialTabState(seenSet),
    trending: createInitialTabState(seenSet),
    latest: createInitialTabState(seenSet),
  }));

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  const seenSetRef = useRef(seenSet);
  seenSetRef.current = seenSet;

  const inFlightRef = useRef<Record<FeedTab, boolean>>({
    'for-you': false,
    trending: false,
    latest: false,
  });

  // Reuse the initial latest-cloud page when switching between tabs unless refreshed
  const initialPageCacheRef = useRef<{
    items: SlangEntry[];
    lastDoc: QueryDocumentSnapshot<DocumentData> | null;
    cloudExhausted: boolean;
  } | null>(null);

  const autoFillRoundsRef = useRef(0);
  const lastFeedVersionRef = useRef(feedVersion);

  const fetchNextPage = useCallback(
    async (tab: FeedTab, isRefresh = false) => {
      if (inFlightRef.current[tab]) return;
      const current = tabsRef.current[tab];

      const hasMoreEditorial = current.editorialOffset < SEED_SLANG_ENTRIES.length;
      if (!isRefresh && current.initialized && current.cloudExhausted && !hasMoreEditorial) {
        return;
      }

      if (isRefresh) {
        initialPageCacheRef.current = null;
        autoFillRoundsRef.current = 0;
      }

      inFlightRef.current[tab] = true;

      const nextSeed = isRefresh
        ? `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        : current.sessionSeed;
      const nextSeenSnapshot =
        isRefresh || !current.initialized ? new Set(seenSetRef.current) : current.seenSnapshot;

      setTabs((prev) => ({
        ...prev,
        [tab]: {
          ...prev[tab],
          loadingInitial: isRefresh || !prev[tab].initialized,
          loadingMore: !isRefresh && prev[tab].initialized,
          error: null,
          sessionSeed: nextSeed,
          seenSnapshot: nextSeenSnapshot,
        },
      }));

      try {
        let nextCloudItems: SlangEntry[] = [];
        let nextLastDoc = isRefresh ? null : current.lastCloudDoc;
        let nextCloudExhausted = isRefresh ? false : current.cloudExhausted;
        let nextEditorialOffset = isRefresh ? 0 : current.editorialOffset;

        if (!nextCloudExhausted) {
          if (!nextLastDoc && initialPageCacheRef.current) {
            nextCloudItems = initialPageCacheRef.current.items;
            nextLastDoc = initialPageCacheRef.current.lastDoc;
            nextCloudExhausted = initialPageCacheRef.current.cloudExhausted;
          } else {
            const baseConstraints = [
              orderBy('createdAt', 'desc'),
              limit(FEED_PAGE_SIZE),
            ];
            const q = nextLastDoc
              ? query(collection(db, 'slang'), ...baseConstraints, startAfter(nextLastDoc))
              : query(collection(db, 'slang'), ...baseConstraints);

            const snap = await getDocs(q);
            nextCloudItems = snap.docs.map(mapCloudSlangDoc);
            const isFirstPage = !nextLastDoc;
            nextLastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : nextLastDoc;
            if (snap.docs.length < FEED_PAGE_SIZE) {
              nextCloudExhausted = true;
            }
            if (isFirstPage) {
              initialPageCacheRef.current = {
                items: nextCloudItems,
                lastDoc: nextLastDoc,
                cloudExhausted: nextCloudExhausted,
              };
            }
            if (nextCloudItems.length > 0) {
              registerCloudEntries(nextCloudItems);
            }
          }
        }

        // Fill remainder of page with paginated inaugural editorial archive entries once cloud pages finish
        const neededEditorial = Math.max(0, FEED_PAGE_SIZE - nextCloudItems.length);
        let nextEditorialItems: SlangEntry[] = [];
        if (nextCloudExhausted && neededEditorial > 0 && nextEditorialOffset < SEED_SLANG_ENTRIES.length) {
          const slice = SEED_SLANG_ENTRIES.slice(
            nextEditorialOffset,
            nextEditorialOffset + neededEditorial
          );
          nextEditorialItems = slice.map((seed) => ({ ...seed, isCloud: false }));
          nextEditorialOffset += slice.length;
        }

        const combinedBatch = [...nextCloudItems, ...nextEditorialItems];

        setTabs((prev) => {
          const base = isRefresh ? [] : prev[tab].rawItems;
          const existingCloudSlugs = new Set(
            [...base, ...nextCloudItems]
              .filter((e) => e.isCloud)
              .map((e) => e.slug.toLowerCase())
          );
          const filteredBatch = combinedBatch.filter(
            (item) => item.isCloud || !existingCloudSlugs.has(item.slug.toLowerCase())
          );
          const merged = mergeUniqueEntries(base, filteredBatch);

          return {
            ...prev,
            [tab]: {
              ...prev[tab],
              rawItems: merged,
              lastCloudDoc: nextLastDoc,
              cloudExhausted: nextCloudExhausted,
              editorialOffset: nextEditorialOffset,
              initialized: true,
              loadingInitial: false,
              loadingMore: false,
              error: null,
            },
          };
        });
      } catch {
        setTabs((prev) => ({
          ...prev,
          [tab]: {
            ...prev[tab],
            loadingInitial: false,
            loadingMore: false,
            error: 'Could not load more slangs right now. Check your connection and try again.',
          },
        }));
      } finally {
        inFlightRef.current[tab] = false;
      }
    },
    [registerCloudEntries]
  );

  // Load initial page whenever user switches to an uninitialized tab
  useEffect(() => {
    const state = tabsRef.current[activeTab];
    if (!state.initialized && !inFlightRef.current[activeTab]) {
      void fetchNextPage(activeTab, false);
    }
  }, [activeTab, fetchNextPage]);

  // Revalidate active tab cleanly when a user publishes or deletes a slang
  useEffect(() => {
    if (feedVersion === lastFeedVersionRef.current) return;
    lastFeedVersionRef.current = feedVersion;
    void fetchNextPage(activeTab, true);
  }, [feedVersion, activeTab, fetchNextPage]);

  const currentTabState = tabs[activeTab];

  // Overlay live vote scores / comment counts / deletions without resetting scroll position
  const hydratedItems = useMemo(() => {
    const liveCloudById = new Map<string, SlangEntry>();
    cloudEntries.forEach((entry) => liveCloudById.set(entry.id, entry));

    return currentTabState.rawItems.map((item) => {
      if (item.isCloud) {
        const live = liveCloudById.get(item.id);
        return live ?? item;
      }
      const vote = currentUserVotes[item.id];
      const delta = vote === 'up' ? 1 : 0;
      return {
        ...item,
        score: item.score + delta,
      };
    });
  }, [currentTabState.rawItems, cloudEntries, currentUserVotes]);

  const followedUidsSet = useMemo(() => new Set(followingUids), [followingUids]);

  const rankedItems = useMemo(() => {
    return rankFeedEntries(hydratedItems, activeTab, {
      followedUids: followedUidsSet,
      sessionSeed: currentTabState.sessionSeed,
    });
  }, [hydratedItems, activeTab, followedUidsSet, currentTabState.sessionSeed]);

  const hasMore =
    !currentTabState.cloudExhausted ||
    currentTabState.editorialOffset < SEED_SLANG_ENTRIES.length;

  // For You hides previously seen items while unseen items remain; resurfaces seen once unseen are exhausted
  const { unseenItems, seenRecapItems } = useMemo(() => {
    if (activeTab !== 'for-you') {
      return { unseenItems: rankedItems, seenRecapItems: [] as SlangEntry[] };
    }
    const { unseen, seen } = partitionUnseenAndSeen(rankedItems, currentTabState.seenSnapshot);
    if (unseen.length > 0 && hasMore) {
      return { unseenItems: unseen, seenRecapItems: [] as SlangEntry[] };
    }
    return { unseenItems: unseen, seenRecapItems: seen };
  }, [activeTab, rankedItems, currentTabState.seenSnapshot, hasMore]);

  // If For You filtered out almost everything on the current page, auto-load at most 1 extra page
  useEffect(() => {
    if (
      activeTab === 'for-you' &&
      currentTabState.initialized &&
      !currentTabState.loadingInitial &&
      !currentTabState.loadingMore &&
      !currentTabState.error &&
      hasMore &&
      unseenItems.length < 3 &&
      autoFillRoundsRef.current < 1
    ) {
      autoFillRoundsRef.current += 1;
      void fetchNextPage('for-you', false);
    }
  }, [
    activeTab,
    currentTabState.initialized,
    currentTabState.loadingInitial,
    currentTabState.loadingMore,
    currentTabState.error,
    hasMore,
    unseenItems.length,
    fetchNextPage,
  ]);

  const loadMore = useCallback(() => {
    void fetchNextPage(activeTab, false);
  }, [activeTab, fetchNextPage]);

  const refresh = useCallback(() => {
    void fetchNextPage(activeTab, true);
  }, [activeTab, fetchNextPage]);

  const retry = useCallback(() => {
    void fetchNextPage(activeTab, !tabsRef.current[activeTab].initialized);
  }, [activeTab, fetchNextPage]);

  return {
    items: activeTab === 'for-you' ? unseenItems : rankedItems,
    seenRecapItems,
    totalLoadedCount: hydratedItems.length,
    loadingInitial: currentTabState.loadingInitial,
    loadingMore: currentTabState.loadingMore,
    hasMore,
    error: currentTabState.error,
    initialized: currentTabState.initialized,
    loadMore,
    refresh,
    retry,
  };
}
