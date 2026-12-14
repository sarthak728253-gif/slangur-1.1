import { SlangEntry } from '../types/slang';

export type FeedTab = 'for-you' | 'trending' | 'latest';

export const DEFAULT_FEED_TAB: FeedTab = 'for-you';
export const FEED_PAGE_SIZE = 10;
export const MAX_SEEN_HISTORY = 200;

export interface ForYouRankingContext {
  nowMs?: number;
  followedUids?: ReadonlySet<string>;
  followedUsernamesLower?: ReadonlySet<string>;
  seenIds?: ReadonlySet<string>;
  sessionSeed?: string;
}

/**
 * Deterministic lightweight 32-bit FNV-1a string hash mapped to [0, 1).
 * Used for subtle per-session feed freshness without random flicker on re-render.
 */
export function deterministicUnitHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

/**
 * Safely parses an ISO timestamp to epoch milliseconds.
 */
export function safeTimestampMs(iso: string | undefined, fallbackMs: number): number {
  if (!iso) return fallbackMs;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

/**
 * Computes recent-engagement velocity for the Trending tab.
 * Deliberately penalizes stale age so older lifetime-popular slangs
 * do not permanently freeze the top of Trending.
 */
export function computeTrendingVelocityScore(entry: SlangEntry, nowMs = Date.now()): number {
  const createdMs = safeTimestampMs(entry.createdAt, nowMs);
  const lastEngagementMs = safeTimestampMs(entry.lastEngagementAt ?? entry.createdAt, createdMs);

  const ageHours = Math.max(0.5, (nowMs - createdMs) / 3_600_000);
  const engagementAgeHours = Math.max(0.5, (nowMs - lastEngagementMs) / 3_600_000);

  const raises = Math.max(0, entry.uniqueRaisesCount ?? Math.max(0, entry.score));
  const shares = Math.max(0, entry.sharesCount ?? 0);
  const comments = Math.max(0, entry.commentsCount ?? 0);
  const positiveScore = Math.max(0, entry.score);

  // Use sub-linear scaling on raw lifetime score so huge historical totals don't dominate
  const lifetimeWeight = Math.log2(positiveScore + 1) * 1.4;
  const weightedActivity = raises * 3.0 + shares * 4.5 + comments * 2.8 + lifetimeWeight;

  // Time decay based on publication age
  const baseVelocity = (weightedActivity + 1.2) / Math.pow(ageHours + 6, 1.35);

  // Bonus for genuinely recent engagement activity (votes/comments/shares)
  const hasRecentEngagement =
    entry.lastEngagementAt !== undefined && lastEngagementMs > createdMs + 60_000;
  const recentPulse =
    hasRecentEngagement && weightedActivity > 0
      ? (Math.min(weightedActivity, 40) * 0.45) / Math.pow(engagementAgeHours + 2, 1.15)
      : 0;

  // Give live community cloud slangs a slight freshness edge over static inaugural entries
  const cloudBoost = entry.isCloud ? 1.15 : 1.0;

  return Number(((baseVelocity + recentPulse) * cloudBoost).toFixed(6));
}

/**
 * Computes personalized discovery score for the For You feed.
 * Balances publication recency, recent engagement velocity, followed creators,
 * and subtle session variety.
 */
export function computeForYouScore(
  entry: SlangEntry,
  ctx: ForYouRankingContext = {}
): number {
  const nowMs = ctx.nowMs ?? Date.now();
  const createdMs = safeTimestampMs(entry.createdAt, nowMs);
  const ageHours = Math.max(0, (nowMs - createdMs) / 3_600_000);

  // 1. Publication recency component (decays smoothly over ~72h)
  const recencyScore = 18 * Math.exp(-ageHours / 72);

  // 2. Recent engagement velocity component
  const velocityScore = computeTrendingVelocityScore(entry, nowMs) * 22;

  // 3. Creator-follow affinity boost (without letting followed creators monopolize 100%)
  const isFollowedByUid = Boolean(entry.creatorUid && ctx.followedUids?.has(entry.creatorUid));
  const isFollowedByHandle = Boolean(
    ctx.followedUsernamesLower?.has(entry.creatorUsername.toLowerCase())
  );
  const followBoost = isFollowedByUid || isFollowedByHandle ? 14 : 0;

  // 4. Live community publication boost
  const communityBoost = entry.isCloud ? 4 : 0;

  // 5. Mild deterministic session jitter (0 to 3.5 pts) so repeat visits feel varied
  const jitter = ctx.sessionSeed
    ? deterministicUnitHash(`${ctx.sessionSeed}:${entry.id}`) * 3.5
    : 0;

  return Number((recencyScore + velocityScore + followBoost + communityBoost + jitter).toFixed(6));
}

/**
 * Ranks entries for a given feed tab.
 */
export function rankFeedEntries(
  entries: SlangEntry[],
  tab: FeedTab,
  ctx: ForYouRankingContext = {}
): SlangEntry[] {
  const copy = [...entries];
  const nowMs = ctx.nowMs ?? Date.now();

  if (tab === 'latest') {
    return copy.sort((a, b) => {
      const diff = safeTimestampMs(b.createdAt, 0) - safeTimestampMs(a.createdAt, 0);
      if (diff !== 0) return diff;
      return b.id.localeCompare(a.id);
    });
  }

  if (tab === 'trending') {
    return copy.sort((a, b) => {
      const diff =
        computeTrendingVelocityScore(b, nowMs) - computeTrendingVelocityScore(a, nowMs);
      if (Math.abs(diff) > 1e-6) return diff;
      return safeTimestampMs(b.createdAt, 0) - safeTimestampMs(a.createdAt, 0);
    });
  }

  // 'for-you'
  return copy.sort((a, b) => {
    const diff = computeForYouScore(b, ctx) - computeForYouScore(a, ctx);
    if (Math.abs(diff) > 1e-6) return diff;
    return safeTimestampMs(b.createdAt, 0) - safeTimestampMs(a.createdAt, 0);
  });
}

/**
 * Splits ranked entries into unseen vs previously seen lists while preserving relative order.
 * Previously seen items are hidden while unseen items exist, and can resurface
 * cleanly once unseen content is exhausted.
 */
export function partitionUnseenAndSeen(
  entries: SlangEntry[],
  seenIds: ReadonlySet<string>
): { unseen: SlangEntry[]; seen: SlangEntry[] } {
  const unseen: SlangEntry[] = [];
  const seen: SlangEntry[] = [];
  for (const entry of entries) {
    if (seenIds.has(entry.id)) {
      seen.push(entry);
    } else {
      unseen.push(entry);
    }
  }
  return { unseen, seen };
}

/**
 * Merges incoming entries into an existing feed list without duplicate IDs.
 * Updates existing items in-place if newer metadata arrives.
 */
export function mergeUniqueEntries(
  existing: SlangEntry[],
  incoming: SlangEntry[]
): SlangEntry[] {
  const indexById = new Map<string, number>();
  const result = [...existing];
  for (let i = 0; i < result.length; i++) {
    indexById.set(result[i].id, i);
  }
  for (const item of incoming) {
    const existingIdx = indexById.get(item.id);
    if (existingIdx !== undefined) {
      result[existingIdx] = item;
    } else {
      indexById.set(item.id, result.length);
      result.push(item);
    }
  }
  return result;
}

/**
 * Bounded deduplicated queue of seen slang IDs (most recent kept at the end).
 */
export function pruneSeenIds(
  existing: readonly string[],
  newlySeen: readonly string[],
  maxCount = MAX_SEEN_HISTORY
): string[] {
  const ordered: string[] = [];
  const seenSet = new Set<string>();

  const combined = [...existing, ...newlySeen];
  // Walk backwards so most-recent occurrence wins, then reverse back
  for (let i = combined.length - 1; i >= 0; i--) {
    const id = combined[i]?.trim();
    if (!id || seenSet.has(id)) continue;
    seenSet.add(id);
    ordered.push(id);
    if (ordered.length >= maxCount) break;
  }

  return ordered.reverse();
}

/**
 * Compact relative timestamp for social feed cards (e.g., "Just now", "12m", "4h", "3d", "May 14").
 */
export function formatRelativeTime(isoDate: string, nowMs = Date.now()): string {
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return '';

  const diffSeconds = Math.floor((nowMs - ms) / 1000);
  if (diffSeconds < 45) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d`;

  const date = new Date(ms);
  const nowDate = new Date(nowMs);
  const sameYear = date.getUTCFullYear() === nowDate.getUTCFullYear();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}
