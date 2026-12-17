import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceSelfClaimCheckpoint,
  buildPrivateXpStateSeed,
  buildPublicXpProfileSeed,
  calculateLevelFromXp,
  collectSelfClaimCandidates,
  computeUpdatedPeriodXp,
  createEmptySelfClaimCheckpoint,
  CUSTOM_ROLE_UNLOCK_LEVEL,
  evaluateLevelUpCelebration,
  FOLLOWER_MILESTONES,
  formatSelfClaimTruncationWarnings,
  getCrossedFollowerMilestone,
  getDailyChallengesForDate,
  getEligibleFollowerMilestones,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  getLeaderboardScoreForPeriod,
  getNextEligibleFollowerMilestone,
  getProgressionSnapshot,
  isSelfClaimRelevantEventId,
  makeXpNotificationIds,
  persistClaimedEventIdsWithQuotaFallback,
  resolveActiveRoleTitle,
  resolveEffectivePrivateState,
  ROLE_LEVELS,
  serializeClaimedEventIdsForStorage,
  validateCustomRoleTitle,
  XP_REWARDS,
} from './xpLogic';
import type { XpProfile } from '../types/xp';

test('exact 7-level role progression thresholds', () => {
  assert.equal(ROLE_LEVELS.length, 7);
  assert.equal(calculateLevelFromXp(0), 1);
  assert.equal(calculateLevelFromXp(99), 1);
  assert.equal(calculateLevelFromXp(100), 2);
  assert.equal(calculateLevelFromXp(299), 2);
  assert.equal(calculateLevelFromXp(300), 3);
  assert.equal(calculateLevelFromXp(799), 3);
  assert.equal(calculateLevelFromXp(800), 4);
  assert.equal(calculateLevelFromXp(1999), 4);
  assert.equal(calculateLevelFromXp(2000), 5);
  assert.equal(calculateLevelFromXp(4999), 5);
  assert.equal(calculateLevelFromXp(5000), 6);
  assert.equal(calculateLevelFromXp(9999), 6);
  assert.equal(calculateLevelFromXp(10000), 7);
  assert.equal(calculateLevelFromXp(250000), 7);
});

test('progression snapshot computes progress, remaining XP, and Level 7 completed state', () => {
  const lv1 = getProgressionSnapshot(50);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.defaultRole, 'Newbie');
  assert.equal(lv1.xpRemainingToNext, 50);
  assert.equal(lv1.progressPercent, 50);
  assert.equal(lv1.customRoleUnlocked, false);
  assert.equal(lv1.isMaxLevel, false);

  const lv4 = getProgressionSnapshot(800);
  assert.equal(lv4.level, CUSTOM_ROLE_UNLOCK_LEVEL);
  assert.equal(lv4.defaultRole, 'Culture Contributor');
  assert.equal(lv4.customRoleUnlocked, true);
  assert.equal(lv4.xpRemainingToNext, 1200);
  assert.deepEqual(lv4.unlockedLevels, [1, 2, 3, 4]);

  const lv7 = getProgressionSnapshot(10500);
  assert.equal(lv7.level, 7);
  assert.equal(lv7.defaultRole, 'Hall of Fame');
  assert.equal(lv7.isMaxLevel, true);
  assert.equal(lv7.progressPercent, 100);
  assert.equal(lv7.xpRemainingToNext, 0);
  assert.equal(lv7.nextLevel, null);
});

test('custom role title stays locked before Level 4 and activates at Level 4+', () => {
  assert.equal(resolveActiveRoleTitle(3, 'Vibe Architect'), 'Wordsmith');
  assert.equal(resolveActiveRoleTitle(4, 'Vibe Architect'), 'Vibe Architect');
  assert.equal(resolveActiveRoleTitle(4, '   '), 'Culture Contributor');
  assert.equal(resolveActiveRoleTitle(4, null), 'Culture Contributor');
});

test('custom role title validation enforces length, sanitization, profanity, and anti-impersonation', () => {
  assert.equal(validateCustomRoleTitle('  Meme   Curator  ').valid, true);
  assert.equal(validateCustomRoleTitle('  Meme   Curator  ').sanitized, 'Meme Curator');

  assert.equal(validateCustomRoleTitle('A').valid, false);
  assert.equal(validateCustomRoleTitle('This Title Is Way Too Long For Limit').valid, false);
  assert.equal(validateCustomRoleTitle('<script>alert(1)</script>').valid, false);
  assert.equal(validateCustomRoleTitle('Slangur Admin').valid, false);
  assert.equal(validateCustomRoleTitle('Official Staff').valid, false);
  assert.equal(validateCustomRoleTitle('Super Moderator').valid, false);
  assert.equal(validateCustomRoleTitle('Cool Fuckster').valid, false);
});

test('IST (Asia/Kolkata) calendar day, week, and month boundaries roll over at 18:30 UTC', () => {
  // 2026-08-31T18:29:00Z => 2026-08-31 23:59 IST (Monday)
  const beforeMidnightIst = new Date('2026-08-31T18:29:00.000Z');
  // 2026-08-31T18:30:00Z => 2026-09-01 00:00 IST (Tuesday, new month!)
  const afterMidnightIst = new Date('2026-08-31T18:30:00.000Z');

  assert.equal(getIstDateKey(beforeMidnightIst), '2026-08-31');
  assert.equal(getIstMonthKey(beforeMidnightIst), '2026-08');

  assert.equal(getIstDateKey(afterMidnightIst), '2026-09-01');
  assert.equal(getIstMonthKey(afterMidnightIst), '2026-09');

  // Weekly reset check: Sunday 23:59 IST vs Monday 00:00 IST
  // 2026-08-30T18:29:00Z => Sunday 2026-08-30 23:59 IST
  const sundayLateIst = new Date('2026-08-30T18:29:00.000Z');
  // 2026-08-30T18:30:00Z => Monday 2026-08-31 00:00 IST
  const mondayStartIst = new Date('2026-08-30T18:30:00.000Z');
  assert.notEqual(getIstWeekKey(sundayLateIst), getIstWeekKey(mondayStartIst));
});

test('weekly and monthly XP counters reset on new IST periods without affecting lifetime XP or level', () => {
  const mondayOld = new Date('2026-08-24T06:00:00.000Z');
  const tuesdayNewMonth = new Date('2026-09-01T06:00:00.000Z');

  const profile: XpProfile = {
    uid: 'u1',
    username: 'maya.wav',
    avatarUrl: null,
    xp: 850,
    level: 4,
    unlockedLevels: [1, 2, 3, 4],
    defaultRole: 'Culture Contributor',
    customRoleTitle: 'Lore Keeper',
    activeRoleTitle: 'Lore Keeper',
    customRoleUnlocked: true,
    weeklyXp: 150,
    weeklyPeriodKey: getIstWeekKey(mondayOld),
    monthlyXp: 400,
    monthlyPeriodKey: getIstMonthKey(mondayOld),
    lastLoginRewardDate: '2026-08-24',
    followersCount: 12,
    lifetimeUniqueFollowers: 12,
    followingCount: 4,
    lastCelebratedLevel: 4,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-24T00:00:00.000Z',
  };

  // Before earning in new period, leaderboard score for weekly/monthly is 0 while all-time remains 850
  assert.equal(getLeaderboardScoreForPeriod(profile, 'weekly', tuesdayNewMonth), 0);
  assert.equal(getLeaderboardScoreForPeriod(profile, 'monthly', tuesdayNewMonth), 0);
  assert.equal(getLeaderboardScoreForPeriod(profile, 'all-time', tuesdayNewMonth), 850);

  // Earning +50 XP in new week & month resets weekly/monthly to 50 while lifetime becomes 900 and Level stays 4
  const updated = computeUpdatedPeriodXp(profile, XP_REWARDS.publish_slang, tuesdayNewMonth);
  assert.equal(updated.xp, 900);
  assert.equal(updated.level, 4);
  assert.equal(updated.weeklyXp, 50);
  assert.equal(updated.monthlyXp, 50);
  assert.equal(updated.activeRoleTitle, 'Lore Keeper');
});

test('follower milestones and daily challenge definitions match exact specification', () => {
  assert.deepEqual([...FOLLOWER_MILESTONES], [10, 25, 50, 100, 250]);
  assert.equal(getNextEligibleFollowerMilestone(9, new Set()), null);
  assert.equal(getNextEligibleFollowerMilestone(10, new Set()), 10);
  assert.equal(getNextEligibleFollowerMilestone(25, new Set([10])), 25);
  assert.equal(getNextEligibleFollowerMilestone(25, new Set([10, 25])), null);

  assert.equal(getCrossedFollowerMilestone(8, 9), null);
  assert.equal(getCrossedFollowerMilestone(9, 10), 10);
  assert.equal(getCrossedFollowerMilestone(10, 11), null);
  assert.equal(getCrossedFollowerMilestone(24, 25), 25);
  assert.equal(getCrossedFollowerMilestone(49, 50), 50);
  assert.equal(getCrossedFollowerMilestone(99, 100), 100);
  assert.equal(getCrossedFollowerMilestone(249, 250), 250);

  const challenges = getDailyChallengesForDate('2026-12-14');
  assert.equal(challenges.length, 3);
  for (const c of challenges) {
    assert.equal(c.xpReward, 25);
    assert.equal(c.istDate, '2026-12-14');
  }
});

test('Phase 2 public XP profile seed excludes private bookkeeping fields and preserves isPublic', () => {
  const pubSeed = buildPublicXpProfileSeed(
    'uid_123',
    'maya.wav',
    'https://example.com/a.png',
    new Date('2026-12-14T10:00:00Z'),
    false
  );
  assert.equal(pubSeed.isPublic, false);
  assert.equal('lastLoginRewardDate' in pubSeed, false);
  assert.equal('lastCelebratedLevel' in pubSeed, false);
  assert.equal('countsReconciled' in pubSeed, false);
  assert.equal('lastFollowTargetUid' in pubSeed, false);
  assert.equal('lastEventId' in pubSeed, false);

  const privSeed = buildPrivateXpStateSeed('uid_123', {
    lastLoginRewardDate: '2026-12-14',
    lastCelebratedLevel: 3,
    countsReconciled: true,
  });
  assert.equal(privSeed.uid, 'uid_123');
  assert.equal(privSeed.lastLoginRewardDate, '2026-12-14');
  assert.equal(privSeed.lastCelebratedLevel, 3);
  assert.equal(privSeed.countsReconciled, true);
  assert.equal(privSeed.lastFollowTargetUid, '');
});

test('Phase 2 dual-read private state fallback and LevelUpModal hydration gating', () => {
  // 1. Before xpStateLoaded=true, celebration modal must remain suppressed
  const gated = evaluateLevelUpCelebration({
    xpStateLoaded: false,
    xpProfile: { level: 4, xp: 850 },
    lastCelebratedLevel: 3,
  });
  assert.equal(gated, null);

  // 2. Dual-read falls back cleanly to legacy xpProfiles fields when xpState/meta does not exist yet
  const legacyResolved = resolveEffectivePrivateState(null, {
    lastLoginRewardDate: '2026-12-13',
    lastCelebratedLevel: 4,
    countsReconciled: true,
  });
  assert.equal(legacyResolved.lastLoginRewardDate, '2026-12-13');
  assert.equal(legacyResolved.lastCelebratedLevel, 4);
  assert.equal(legacyResolved.countsReconciled, true);

  // Already celebrated Level 4 -> no duplicate modal after hydration
  assert.equal(
    evaluateLevelUpCelebration({
      xpStateLoaded: true,
      xpProfile: { level: 4, xp: 850 },
      lastCelebratedLevel: legacyResolved.lastCelebratedLevel,
    }),
    null
  );

  // 3. Authoritative xpState/meta overrides legacy fields when present
  const stateResolved = resolveEffectivePrivateState(
    {
      uid: 'u1',
      lastLoginRewardDate: '2026-12-14',
      lastCelebratedLevel: 3,
      countsReconciled: false,
      lastFollowTargetUid: '',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-14T00:00:00.000Z',
    },
    {
      lastLoginRewardDate: '2026-12-10',
      lastCelebratedLevel: 1,
      countsReconciled: true,
    }
  );
  assert.equal(stateResolved.lastLoginRewardDate, '2026-12-14');
  assert.equal(stateResolved.lastCelebratedLevel, 3);
  assert.equal(stateResolved.countsReconciled, false);

  // Transition from celebrated level 3 to level 4 shows celebration + custom role unlock
  const celebration = evaluateLevelUpCelebration({
    xpStateLoaded: true,
    xpProfile: { level: 4, xp: 850 },
    lastCelebratedLevel: stateResolved.lastCelebratedLevel,
  });
  assert.ok(celebration);
  assert.equal(celebration.previousLevel, 3);
  assert.equal(celebration.newLevel, 4);
  assert.equal(celebration.unlockedCustomTitle, true);
});

test('deterministic XP notification IDs bind cleanly to eventId', () => {
  const ids = makeXpNotificationIds('creator_share_slg123_sharer1');
  assert.equal(ids.xpNotifId, 'ntf_xp_creator_share_slg123_sharer1');
  assert.equal(ids.levelUpNotifId, 'ntf_lvl_creator_share_slg123_sharer1');
  assert.equal(ids.customRoleNotifId, 'ntf_role_creator_share_slg123_sharer1');
});

test('high-volume creator self-claim planner recovers follower milestones and >100-event / >50-slang rewards without skipping', () => {
  const uid = 'creator_high_vol';
  const claimed = new Set<string>();
  // Simulate 150 previously claimed events (beyond legacy 100-event limit)
  for (let i = 0; i < 150; i += 1) {
    claimed.add(`daily_login_${uid}_2026-01-${String((i % 28) + 1).padStart(2, '0')}`);
    claimed.add(`raise_milestone_slg_${i}`);
  }
  claimed.add(`follower_milestone_${uid}_10`);

  // Simulate 65 slangs where slang #60 has a newly eligible raise milestone and slang #64 has sharer #30
  const slangs = Array.from({ length: 65 }, (_, i) => ({
    id: `slg_${i}`,
    term: `Term ${i}`,
    slug: `term-${i}`,
    uniqueRaisesCount: i === 60 ? 12 : i < 150 ? 10 : 3,
    sharerUids: i === 64 ? ['sharer_30', uid] : [],
  }));
  // Pretend slang #60 was not yet claimed
  claimed.delete('raise_milestone_slg_60');

  assert.deepEqual(getEligibleFollowerMilestones(30, claimed, uid), [25]);

  const candidates = collectSelfClaimCandidates({
    uid,
    lifetimeUniqueFollowers: 30,
    slangs,
    claimedEventIds: claimed,
  });

  const ids = candidates.map((c) => c.eventId);
  assert.ok(ids.includes(`follower_milestone_${uid}_25`));
  assert.ok(ids.includes('raise_milestone_slg_60'));
  assert.ok(ids.includes('creator_share_slg_64_sharer_30'));
  // Self-share UID is filtered out cleanly
  assert.ok(!ids.includes(`creator_share_slg_64_${uid}`));
});

test('self-claim truncation tracks xpEvents, slangs, and uniqueSharers independently and clears cursors on full pass', () => {
  const initial = createEmptySelfClaimCheckpoint();
  const pass1 = advanceSelfClaimCheckpoint(initial, {
    eventsTruncated: true,
    lastEventId: 'ev_5000',
    slangsTruncated: true,
    lastSlangId: 'slg_1000',
    processedSlangIds: ['slg_999', 'slg_1000'],
    truncatedSharerCursorBySlangId: { slg_999: 'sharer_1000' },
    nowIso: '2026-12-17T07:10:00Z',
  });

  assert.equal(pass1.nextEventIdCursor, 'ev_5000');
  assert.equal(pass1.nextSlangIdCursor, 'slg_1000');
  assert.deepEqual(pass1.nextSharerCursorBySlangId, { slg_999: 'sharer_1000' });

  const warnings1 = formatSelfClaimTruncationWarnings({
    eventsScanned: 5000,
    eventsTruncated: true,
    resumedFromEventCursor: null,
    nextEventCursor: pass1.nextEventIdCursor,
    slangsScanned: 1000,
    slangsTruncated: true,
    resumedFromSlangCursor: null,
    nextSlangCursor: pass1.nextSlangIdCursor,
    sharersScanned: 1000,
    truncatedSharerSlangIds: ['slg_999'],
    sharersTruncatedCount: 1,
    completedFullSlangPass: false,
  });
  assert.equal(warnings1.length, 3);
  assert.match(warnings1[0], /xpEvents scan reached cap/);
  assert.match(warnings1[1], /Creator slang scan reached cap/);
  assert.match(warnings1[2], /uniqueSharers scan reached cap/);

  // Pass 2 completes events & slangs, resolves slg_999 sharers, and clears cursors
  const pass2 = advanceSelfClaimCheckpoint(pass1, {
    eventsTruncated: false,
    lastEventId: 'ev_5120',
    slangsTruncated: false,
    lastSlangId: 'slg_1040',
    processedSlangIds: ['slg_999', 'slg_1040'],
    truncatedSharerCursorBySlangId: {},
    nowIso: '2026-12-17T07:15:00Z',
  });

  assert.equal(pass2.nextEventIdCursor, null);
  assert.equal(pass2.nextSlangIdCursor, null);
  assert.deepEqual(pass2.nextSharerCursorBySlangId, {});
});

test('self-claim cache retains >1,500 self-claim event IDs across passes and drops noisy non-self-claim events', () => {
  const uid = 'creator_large';
  const pass1Events = new Set<string>();

  // Simulate Pass 1 scanning 5,000 events: mix of noisy daily_login/share_slang + 2,600 self-claim events
  for (let i = 0; i < 2400; i += 1) {
    pass1Events.add(`daily_login_${uid}_2026-01-${String((i % 28) + 1).padStart(2, '0')}_${i}`);
    pass1Events.add(`raise_milestone_slg_${i}`);
  }
  for (let j = 0; j < 200; j += 1) {
    pass1Events.add(`creator_share_slg_${j}_sharer_${j}`);
  }
  pass1Events.add(`follower_milestone_${uid}_10`);

  assert.equal(isSelfClaimRelevantEventId(`follower_milestone_${uid}_10`), true);
  assert.equal(isSelfClaimRelevantEventId('daily_login_u1_2026-12-17'), false);

  const mockStore = new Map<string, string>();
  const persisted = persistClaimedEventIdsWithQuotaFallback(
    {
      setItem: (k, v) => mockStore.set(k, v),
    },
    `slangur_xp_claimed_events_v1_${uid}`,
    pass1Events
  );

  // All 2,601 self-claim IDs preserved cleanly beyond the old 1,500 cap; noisy events dropped
  assert.equal(persisted.length, 2601);
  assert.ok(persisted.includes('raise_milestone_slg_0'));
  assert.ok(persisted.includes(`follower_milestone_${uid}_10`));

  // Pass 2 loads cached IDs and scans events 5,001..5,020 (including 1 new unclaimed slang)
  const pass2Known = new Set<string>(
    JSON.parse(mockStore.get(`slangur_xp_claimed_events_v1_${uid}`)!) as string[]
  );
  pass2Known.add('raise_milestone_slg_2400');

  const slangs = [
    ...Array.from({ length: 2401 }, (_, i) => ({
      id: `slg_${i}`,
      term: `Term ${i}`,
      slug: `term-${i}`,
      uniqueRaisesCount: 15,
      sharerUids: [],
    })),
    {
      id: 'slg_brand_new_unclaimed',
      term: 'Brand New',
      slug: 'brand-new',
      uniqueRaisesCount: 12,
      sharerUids: [],
    },
  ];

  const candidates = collectSelfClaimCandidates({
    uid,
    lifetimeUniqueFollowers: 10,
    slangs,
    claimedEventIds: pass2Known,
  });

  // Zero redundant probes for slg_0..slg_2400 or follower_milestone_10; only slg_brand_new_unclaimed proposed!
  assert.deepEqual(
    candidates.map((c) => c.eventId),
    ['raise_milestone_slg_brand_new_unclaimed']
  );

  // Verify quota fallback shrinks non-milestone IDs while always preserving follower milestones
  let attempts = 0;
  const shrunk = persistClaimedEventIdsWithQuotaFallback(
    {
      setItem: () => {
        attempts += 1;
        if (attempts <= 2) throw new Error('QuotaExceededError');
      },
    },
    'k',
    serializeClaimedEventIdsForStorage(pass1Events)
  );
  assert.ok(attempts > 2);
  assert.ok(shrunk.includes(`follower_milestone_${uid}_10`));
});

test('uniqueSharers read failure preserves existing/partial cursor and marks scan incomplete', () => {
  const prev = {
    nextEventIdCursor: 'ev_5000',
    nextSlangIdCursor: null,
    nextSharerCursorBySlangId: {
      slg_existing_cursor: 'sharer_1000',
      slg_will_complete: 'sharer_200',
    },
    updatedAt: '2026-12-17T07:00:00Z',
  };

  const next = advanceSelfClaimCheckpoint(prev, {
    eventsTruncated: false,
    eventsFailed: true,
    lastEventId: null, // Should preserve prev.nextEventIdCursor on event failure!
    slangsTruncated: false,
    slangsFailed: false,
    lastSlangId: 'slg_will_complete',
    processedSlangIds: ['slg_existing_cursor', 'slg_partial_fail', 'slg_will_complete'],
    truncatedSharerCursorBySlangId: {},
    failedSharerSlangIds: ['slg_existing_cursor', 'slg_partial_fail'],
    lastSharerCursorBySlangId: {
      slg_partial_fail: 'sharer_300',
    },
    nowIso: '2026-12-17T07:20:00Z',
  });

  // Valid cursor for slg_existing_cursor must NOT be deleted when read fails!
  assert.equal(next.nextSharerCursorBySlangId.slg_existing_cursor, 'sharer_1000');
  // Partial page cursor before failure is saved for resume
  assert.equal(next.nextSharerCursorBySlangId.slg_partial_fail, 'sharer_300');
  // Cleanly completed slang has its cursor cleared
  assert.equal('slg_will_complete' in next.nextSharerCursorBySlangId, false);
  // Preserved event cursor on event read failure
  assert.equal(next.nextEventIdCursor, 'ev_5000');

  const warnings = formatSelfClaimTruncationWarnings({
    eventsScanned: 0,
    eventsTruncated: false,
    eventsReadFailed: true,
    resumedFromEventCursor: 'ev_5000',
    nextEventCursor: next.nextEventIdCursor,
    slangsScanned: 3,
    slangsTruncated: false,
    slangsReadFailed: false,
    resumedFromSlangCursor: null,
    nextSlangCursor: null,
    sharersScanned: 300,
    truncatedSharerSlangIds: [],
    sharersTruncatedCount: 0,
    sharersReadFailedSlangIds: ['slg_existing_cursor', 'slg_partial_fail'],
    sharersReadFailedCount: 2,
    completedFullSlangPass: false,
  });

  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /xpEvents scan interrupted by a read error/);
  assert.match(warnings[1], /uniqueSharers scan failed on 2 slang\(s\)/);
});
