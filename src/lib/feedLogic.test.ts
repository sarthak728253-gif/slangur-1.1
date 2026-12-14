import assert from 'node:assert/strict';
import test from 'node:test';
import { SlangEntry } from '../types/slang';
import {
  computeForYouScore,
  computeTrendingVelocityScore,
  formatRelativeTime,
  mergeUniqueEntries,
  partitionUnseenAndSeen,
  pruneSeenIds,
  rankFeedEntries,
} from './feedLogic';

const NOW_MS = Date.parse('2026-06-15T12:00:00.000Z');

function makeEntry(overrides: Partial<SlangEntry>): SlangEntry {
  return {
    id: 'slg_test',
    slug: 'test-slang',
    term: 'Test Slang',
    definition: 'A test slang definition used for ranking checks.',
    category: 'Internet Culture',
    creatorUid: 'uid_creator_a',
    creatorUsername: 'creator.a',
    createdAt: new Date(NOW_MS - 3_600_000).toISOString(),
    score: 0,
    uniqueRaisesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    isCloud: true,
    ...overrides,
  };
}

test('computeTrendingVelocityScore favors recent growing slangs over stale high-lifetime posts', () => {
  const recentActive = makeEntry({
    id: 'slg_recent',
    createdAt: new Date(NOW_MS - 2 * 3_600_000).toISOString(),
    score: 12,
    uniqueRaisesCount: 12,
    sharesCount: 4,
    commentsCount: 5,
  });

  const staleViral = makeEntry({
    id: 'slg_stale',
    createdAt: new Date(NOW_MS - 90 * 24 * 3_600_000).toISOString(),
    score: 850,
    uniqueRaisesCount: 850,
    sharesCount: 40,
    commentsCount: 30,
  });

  const recentScore = computeTrendingVelocityScore(recentActive, NOW_MS);
  const staleScore = computeTrendingVelocityScore(staleViral, NOW_MS);
  assert.ok(
    recentScore > staleScore,
    `Expected recent active slang (${recentScore}) to outrank 90-day-old slang (${staleScore})`
  );
});

test('computeTrendingVelocityScore boosts posts with very recent engagement activity', () => {
  const quietOlder = makeEntry({
    id: 'slg_quiet',
    createdAt: new Date(NOW_MS - 48 * 3_600_000).toISOString(),
    score: 8,
    uniqueRaisesCount: 8,
  });

  const freshlyEngaged = makeEntry({
    id: 'slg_engaged',
    createdAt: new Date(NOW_MS - 48 * 3_600_000).toISOString(),
    lastEngagementAt: new Date(NOW_MS - 20 * 60_000).toISOString(),
    score: 8,
    uniqueRaisesCount: 8,
  });

  assert.ok(
    computeTrendingVelocityScore(freshlyEngaged, NOW_MS) >
      computeTrendingVelocityScore(quietOlder, NOW_MS)
  );
});

test('computeForYouScore boosts followed creators while still considering recency & engagement', () => {
  const followedCreatorPost = makeEntry({
    id: 'slg_followed',
    creatorUid: 'uid_fav',
    creatorUsername: 'maya.wav',
    createdAt: new Date(NOW_MS - 5 * 3_600_000).toISOString(),
    score: 3,
    uniqueRaisesCount: 3,
  });

  const strangerPost = makeEntry({
    id: 'slg_stranger',
    creatorUid: 'uid_other',
    creatorUsername: 'other.user',
    createdAt: new Date(NOW_MS - 5 * 3_600_000).toISOString(),
    score: 3,
    uniqueRaisesCount: 3,
  });

  const ctx = {
    nowMs: NOW_MS,
    followedUids: new Set(['uid_fav']),
  };

  assert.ok(
    computeForYouScore(followedCreatorPost, ctx) > computeForYouScore(strangerPost, ctx)
  );
});

test('rankFeedEntries sorts Latest strictly in descending publication order', () => {
  const oldest = makeEntry({ id: 'a', createdAt: '2026-06-10T00:00:00.000Z', score: 999 });
  const middle = makeEntry({ id: 'b', createdAt: '2026-06-12T00:00:00.000Z', score: 1 });
  const newest = makeEntry({ id: 'c', createdAt: '2026-06-15T11:55:00.000Z', score: 0 });

  const sorted = rankFeedEntries([oldest, newest, middle], 'latest', { nowMs: NOW_MS });
  assert.deepEqual(
    sorted.map((e) => e.id),
    ['c', 'b', 'a']
  );
});

test('partitionUnseenAndSeen separates unseen and seen entries without losing order', () => {
  const a = makeEntry({ id: 'a' });
  const b = makeEntry({ id: 'b' });
  const c = makeEntry({ id: 'c' });
  const d = makeEntry({ id: 'd' });

  const { unseen, seen } = partitionUnseenAndSeen([a, b, c, d], new Set(['b', 'd']));
  assert.deepEqual(
    unseen.map((e) => e.id),
    ['a', 'c']
  );
  assert.deepEqual(
    seen.map((e) => e.id),
    ['b', 'd']
  );
});

test('mergeUniqueEntries deduplicates by id and refreshes updated fields', () => {
  const first = makeEntry({ id: 'slg_1', score: 2 });
  const second = makeEntry({ id: 'slg_2', score: 5 });
  const updatedFirst = makeEntry({ id: 'slg_1', score: 9 });
  const third = makeEntry({ id: 'slg_3', score: 1 });

  const merged = mergeUniqueEntries([first, second], [updatedFirst, third]);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].score, 9);
  assert.deepEqual(
    merged.map((e) => e.id),
    ['slg_1', 'slg_2', 'slg_3']
  );
});

test('pruneSeenIds deduplicates and respects maximum history cap', () => {
  const result = pruneSeenIds(['a', 'b', 'c'], ['b', 'd', 'e'], 4);
  assert.deepEqual(result, ['c', 'b', 'd', 'e']);
});

test('formatRelativeTime renders compact social timestamps', () => {
  assert.equal(formatRelativeTime(new Date(NOW_MS - 15_000).toISOString(), NOW_MS), 'Just now');
  assert.equal(formatRelativeTime(new Date(NOW_MS - 12 * 60_000).toISOString(), NOW_MS), '12m');
  assert.equal(formatRelativeTime(new Date(NOW_MS - 5 * 3_600_000).toISOString(), NOW_MS), '5h');
  assert.equal(formatRelativeTime(new Date(NOW_MS - 3 * 86_400_000).toISOString(), NOW_MS), '3d');
});
