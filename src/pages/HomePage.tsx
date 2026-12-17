import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Flame,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { Button, LinkButton } from '../components/Button';
import { FeedCommentDrawer } from '../components/FeedCommentDrawer';
import { FeedSlangCard } from '../components/FeedSlangCard';
import { RoleBadge } from '../components/RoleBadge';
import { useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { useInfiniteFeed } from '../hooks/useInfiniteFeed';
import { useSeenHistory } from '../hooks/useSeenHistory';
import { DEFAULT_FEED_TAB, FeedTab } from '../lib/feedLogic';
import { SlangEntry } from '../types/slang';

const FEED_TABS: Array<{
  id: FeedTab;
  label: string;
  description: string;
  icon: typeof Sparkles;
}> = [
  {
    id: 'for-you',
    label: 'For You',
    description: 'Fresh slang mixed with recent hits & creators you follow.',
    icon: Sparkles,
  },
  {
    id: 'trending',
    label: 'Trending',
    description: 'Words picking up raises, shares & replies right now.',
    icon: Flame,
  },
  {
    id: 'latest',
    label: 'Latest',
    description: 'Brand new drops straight off the internet.',
    icon: Clock,
  },
];

function FeedCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="border-2 border-[#080808]/20 dark:border-[#F8F7EF]/15 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 animate-pulse space-y-4"
    >
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 bg-[#080808]/12 dark:bg-[#F8F7EF]/12" />
        <div className="space-y-2 flex-1">
          <div className="h-3.5 w-32 bg-[#080808]/12 dark:bg-[#F8F7EF]/12" />
          <div className="h-2.5 w-24 bg-[#080808]/8 dark:bg-[#F8F7EF]/8" />
        </div>
      </div>
      <div className="h-8 w-48 bg-[#080808]/14 dark:bg-[#F8F7EF]/14" />
      <div className="space-y-2">
        <div className="h-3.5 w-full bg-[#080808]/10 dark:bg-[#F8F7EF]/10" />
        <div className="h-3.5 w-5/6 bg-[#080808]/10 dark:bg-[#F8F7EF]/10" />
      </div>
      <div className="pt-3 border-t border-[#080808]/10 dark:border-[#F8F7EF]/10 flex justify-between">
        <div className="h-9 w-36 bg-[#080808]/10 dark:bg-[#F8F7EF]/10" />
        <div className="h-9 w-28 bg-[#080808]/10 dark:bg-[#F8F7EF]/10" />
      </div>
    </div>
  );
}

export function HomePage() {
  const { firebaseUser, currentUser, openAuthModal } = useSlang();
  const {
    topCreators,
    loadTopCreators,
    ensureXpProfilesLoaded,
    ownXpProfile,
    dailyChallenges,
  } = useXp();

  const [activeTab, setActiveTab] = useState<FeedTab>(DEFAULT_FEED_TAB);
  const [commentDrawerEntry, setCommentDrawerEntry] = useState<SlangEntry | null>(null);

  const { seenSet, markSeen } = useSeenHistory();
  const {
    items,
    seenRecapItems,
    totalLoadedCount,
    loadingInitial,
    loadingMore,
    hasMore,
    error,
    initialized,
    loadMore,
    refresh,
    retry,
  } = useInfiniteFeed(activeTab, seenSet);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Load bounded top 5 creators only when desktop discovery rail is visible (>= 1280px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1280px)');
    if (mq.matches) {
      void loadTopCreators(5);
    }
    const handleMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        void loadTopCreators(5);
      }
    };
    mq.addEventListener('change', handleMediaChange);
    return () => mq.removeEventListener('change', handleMediaChange);
  }, [loadTopCreators]);

  // Batch-load XP profiles only for visible feed card creators
  useEffect(() => {
    const uids = new Set<string>();
    items.forEach((item) => {
      if (item.creatorUid) uids.add(item.creatorUid);
    });
    seenRecapItems.forEach((item) => {
      if (item.creatorUid) uids.add(item.creatorUid);
    });
    if (uids.size > 0) {
      void ensureXpProfilesLoaded(Array.from(uids));
    }
  }, [items, seenRecapItems, ensureXpProfilesLoaded]);

  // Automatic cursor-paginated infinite scroll via IntersectionObserver
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    if (!hasMore || loadingInitial || loadingMore || Boolean(error)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '320px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingInitial, loadingMore, error, loadMore, activeTab, totalLoadedCount]);

  const unclaimedChallengeCount = useMemo(
    () => dailyChallenges.filter((c) => !c.claimed).length,
    [dailyChallenges]
  );

  const activeTabMeta = FEED_TABS.find((t) => t.id === activeTab) ?? FEED_TABS[0];

  const handleTabSwitch = (nextTab: FeedTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F8F7EF] dark:bg-[#101010]">
      {/* Sticky Feed Tab Bar — For You (default), Trending, Latest */}
      <div className="sticky top-14 lg:top-0 z-20 border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F8F7EF]/96 dark:bg-[#101010]/96 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Slang feed tabs"
            className="flex items-stretch flex-1 sm:flex-initial"
          >
            {FEED_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`feed-tab-${tab.id}`}
                  onClick={() => handleTabSwitch(tab.id)}
                  className={`relative flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 sm:px-5 h-12 sm:h-14 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#080808] dark:text-[#F1F56A]'
                      : 'text-[#080808]/60 hover:text-[#080808] dark:text-[#F8F7EF]/60 dark:hover:text-[#F8F7EF]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={isActive ? 2.5 : 2} />
                  <span>{tab.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-2 right-2 h-[3px] bg-[#080808] dark:bg-[#F1F56A]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={refresh}
            disabled={loadingInitial}
            aria-label={`Refresh ${activeTabMeta.label} feed`}
            data-testid="feed-refresh-btn"
            className="inline-flex h-9 items-center gap-1.5 px-2.5 sm:px-3 text-xs font-bold border border-[#080808]/35 dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] hover:bg-[#F1F56A] dark:hover:bg-[#252525] dark:hover:border-[#F1F56A] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingInitial ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Feed + Desktop Right Discovery Rail */}
      <div className="mx-auto max-w-6xl px-3 sm:px-6 lg:px-8 py-5 sm:py-7">
        <div className="flex items-start gap-8">
          {/* Center Social Slang Feed Stream */}
          <section
            aria-label={`${activeTabMeta.label} slang feed`}
            className="flex-1 min-w-0 max-w-[680px] mx-auto xl:mx-0 space-y-4 sm:space-y-5"
          >
            {/* Compact Editorial Masthead Strip — keeps first slang card visible above the fold */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#080808] dark:border-[#F1F56A]/60 bg-[#F1F56A] dark:bg-[#1C1C1C] px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl leading-none tracking-tight text-[#080808] dark:text-[#F1F56A]">
                  {activeTab === 'for-you'
                    ? 'FOR YOU — LIVING LEXICON'
                    : activeTab === 'trending'
                      ? 'TRENDING RIGHT NOW'
                      : 'FRESH OFF THE INTERNET'}
                </h1>
                <p className="mt-1 text-xs font-medium text-[#080808]/80 dark:text-[#F8F7EF]/75">
                  {activeTabMeta.description}
                </p>
              </div>
              <Link
                to="/submit"
                className="hidden sm:inline-flex xl:hidden items-center gap-1.5 bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] px-3 py-2 text-xs font-bold rounded-[2px] whitespace-nowrap hover:bg-[#E95B9C] hover:text-[#080808] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
                Drop word
              </Link>
            </div>

            {/* Error State Banner (preserves any already-loaded items) */}
            {error && (
              <div
                role="alert"
                className="border-2 border-[#E95B9C] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-sm font-medium text-[#080808] dark:text-[#F8F7EF]">
                  <AlertCircle className="h-4 w-4 text-[#E95B9C] shrink-0" />
                  <span>{error}</span>
                </div>
                <Button type="button" variant="primary" size="sm" onClick={retry}>
                  Retry
                </Button>
              </div>
            )}

            {/* Initial Loading Skeletons */}
            {loadingInitial && items.length === 0 && seenRecapItems.length === 0 ? (
              <div className="space-y-4 sm:space-y-5" aria-label="Loading slang feed">
                <FeedCardSkeleton />
                <FeedCardSkeleton />
                <FeedCardSkeleton />
              </div>
            ) : (
              <>
                {/* Primary Feed Cards */}
                {items.map((entry) => (
                  <FeedSlangCard
                    key={entry.id}
                    entry={entry}
                    onOpenComments={(target) => setCommentDrawerEntry(target)}
                    onSeen={markSeen}
                  />
                ))}

                {/* Resurfaced Previously Seen Slangs in For You once unseen content is exhausted */}
                {activeTab === 'for-you' && seenRecapItems.length > 0 && (
                  <div className="space-y-4 sm:space-y-5 pt-2">
                    <div className="flex items-center gap-3 py-2">
                      <div className="h-[2px] flex-1 bg-[#080808]/20 dark:bg-[#F8F7EF]/20" />
                      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F1F56A] whitespace-nowrap">
                        All caught up · Resurfacing earlier slangs
                      </span>
                      <div className="h-[2px] flex-1 bg-[#080808]/20 dark:bg-[#F8F7EF]/20" />
                    </div>

                    {seenRecapItems.map((entry) => (
                      <FeedSlangCard
                        key={entry.id}
                        entry={entry}
                        onOpenComments={(target) => setCommentDrawerEntry(target)}
                        onSeen={markSeen}
                      />
                    ))}
                  </div>
                )}

                {/* Empty Feed Fallback (only if genuinely 0 entries loaded and no error) */}
                {initialized &&
                  !loadingInitial &&
                  !error &&
                  items.length === 0 &&
                  seenRecapItems.length === 0 && (
                    <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-10 text-center space-y-4">
                      <h2 className="font-display text-2xl text-[#080808] dark:text-[#F8F7EF]">
                        NO SLANG HERE YET.
                      </h2>
                      <p className="text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75">
                        Be the first to coin a word and claim +50 XP.
                      </p>
                      <LinkButton to="/submit" variant="primary">
                        Create your slang +
                      </LinkButton>
                    </div>
                  )}

                {/* Bottom Loading Indicator + Infinite Scroll Sentinel */}
                <div ref={sentinelRef} className="pt-2 pb-4">
                  {loadingMore && (
                    <div
                      role="status"
                      className="flex items-center justify-center gap-2.5 py-6 text-xs font-bold uppercase tracking-[0.12em] text-[#080808]/70 dark:text-[#F1F56A]"
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Loading more slang...</span>
                    </div>
                  )}

                  {!loadingMore && !loadingInitial && hasMore && !error && (
                    <div className="flex justify-center py-3">
                      <Button type="button" variant="secondary" size="sm" onClick={loadMore}>
                        Load more slang
                      </Button>
                    </div>
                  )}

                  {!hasMore && initialized && !loadingInitial && totalLoadedCount > 0 && (
                    <div
                      data-testid="feed-end-state"
                      className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 text-center space-y-3"
                    >
                      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#080808]/55 dark:text-[#F1F56A]">
                        End of feed
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl text-[#080808] dark:text-[#F8F7EF]">
                        YOU’VE SEEN THE LATEST DROPS.
                      </h2>
                      <p className="text-xs sm:text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75 max-w-md mx-auto">
                        Got a phrase your group chat won’t stop saying? Publish it and earn +50 XP.
                      </p>
                      <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                        <LinkButton to="/submit" variant="primary" size="sm">
                          Create Slang +50 XP
                        </LinkButton>
                        <LinkButton to="/explore" variant="secondary" size="sm">
                          Browse full archive
                        </LinkButton>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>

          {/* Desktop Right Discovery Rail (visible at >= 1280px `xl:block`) */}
          <aside
            aria-label="Community highlights"
            className="hidden xl:block w-[320px] shrink-0 sticky top-[76px] space-y-5"
          >
            {/* Drop a Slang CTA */}
            <div className="border-2 border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A] dark:bg-[#1C1C1C] p-5 editorial-shadow-sm space-y-3">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#080808]/75 dark:text-[#F1F56A]">
                Open Submission Desk
              </p>
              <h2 className="font-display text-2xl leading-[0.98] text-[#080808] dark:text-[#F8F7EF]">
                COIN A WORD. EARN +50 XP.
              </h2>
              <p className="text-xs leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/80">
                Put your group chat’s vocabulary on the record and climb Slangur’s 7 creator tiers.
              </p>
              <Link
                to="/submit"
                className="inline-flex w-full items-center justify-center gap-2 bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] border-2 border-[#080808] px-4 py-2.5 text-xs font-bold tracking-wide rounded-[2px] hover:bg-[#E95B9C] hover:text-[#080808] transition-colors"
              >
                CREATE SLANG +
              </Link>
            </div>

            {/* Creator XP Snapshot or Sign-In Prompt */}
            {firebaseUser && currentUser ? (
              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#080808]/65 dark:text-[#F1F56A]">
                    <Zap className="h-3.5 w-3.5" />
                    Your Progress
                  </span>
                  {ownXpProfile && (
                    <span className="font-mono text-xs font-bold text-[#080808] dark:text-[#F8F7EF]">
                      {ownXpProfile.xp.toLocaleString()} XP
                    </span>
                  )}
                </div>

                {ownXpProfile && (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#080808] dark:text-[#F8F7EF]">
                        @{currentUser.username}
                      </span>
                      <RoleBadge
                        level={ownXpProfile.level}
                        title={ownXpProfile.activeRoleTitle}
                        isCustom={Boolean(
                          ownXpProfile.customRoleTitle && ownXpProfile.customRoleUnlocked
                        )}
                        size="sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#080808]/12 dark:border-[#F8F7EF]/12">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#080808]/55 dark:text-[#F8F7EF]/55">
                          Followers
                        </span>
                        <span
                          data-testid="home-card-followers"
                          className="font-mono text-sm font-bold tabular-nums text-[#080808] dark:text-[#F8F7EF]"
                        >
                          {(ownXpProfile.followersCount ?? 0).toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#080808]/55 dark:text-[#F8F7EF]/55">
                          Following
                        </span>
                        <span
                          data-testid="home-card-following"
                          className="font-mono text-sm font-bold tabular-nums text-[#080808] dark:text-[#F8F7EF]"
                        >
                          {(ownXpProfile.followingCount ?? 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <p className="text-xs text-[#080808]/75 dark:text-[#F8F7EF]/75">
                  {unclaimedChallengeCount > 0
                    ? `${unclaimedChallengeCount} daily challenge${unclaimedChallengeCount === 1 ? '' : 's'} active today (+25 XP each).`
                    : 'All daily challenges completed today!'}
                </p>

                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4 hover:decoration-[#E95B9C]"
                >
                  Open XP &amp; Saved stash
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 space-y-3">
                <p className="font-display text-lg leading-tight text-[#080808] dark:text-[#F8F7EF]">
                  PERSONALIZE YOUR FEED.
                </p>
                <p className="text-xs leading-relaxed text-[#080808]/75 dark:text-[#F8F7EF]/75">
                  Sign in with Google to save slangs, follow creators, raise words, and earn XP.
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  onClick={() => openAuthModal('Sign in with Google to unlock XP, follows, and saved slangs.')}
                >
                  Continue with Google
                </Button>
              </div>
            )}

            {/* Mini Top Creators Preview */}
            {topCreators.length > 0 && (
              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#080808]/65 dark:text-[#F1F56A]">
                    <Trophy className="h-3.5 w-3.5" />
                    Top Creators
                  </span>
                  <Link
                    to="/leaderboard"
                    className="text-xs font-bold text-[#080808] dark:text-[#F1F56A] hover:underline underline-offset-4"
                  >
                    See all
                  </Link>
                </div>

                <ol className="space-y-3">
                  {topCreators.map((creator, idx) => (
                    <li key={creator.uid} className="flex items-center justify-between gap-2.5">
                      <Link
                        to={`/profile/${creator.username}`}
                        className="flex items-center gap-2.5 min-w-0 group"
                      >
                        <span className="font-mono text-xs font-bold w-4 text-[#080808]/55 dark:text-[#F8F7EF]/55">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#080808] dark:text-[#F8F7EF] group-hover:underline truncate">
                            @{creator.username}
                          </p>
                          <p className="text-[11px] text-[#080808]/60 dark:text-[#F8F7EF]/60 truncate">
                            {creator.activeRoleTitle}
                          </p>
                        </div>
                      </Link>
                      <span className="font-mono text-xs font-bold text-[#080808] dark:text-[#F1F56A] shrink-0">
                        {creator.xp.toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Inline Feed Comment Drawer (reuses live Firestore CommentsSection) */}
      <FeedCommentDrawer
        entry={commentDrawerEntry}
        onClose={() => setCommentDrawerEntry(null)}
      />
    </div>
  );
}
