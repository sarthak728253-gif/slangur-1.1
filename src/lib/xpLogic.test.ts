import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLevelFromXp,
  computeUpdatedPeriodXp,
  CUSTOM_ROLE_UNLOCK_LEVEL,
  FOLLOWER_MILESTONES,
  getDailyChallengesForDate,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  getLeaderboardScoreForPeriod,
  getNextEligibleFollowerMilestone,
  getProgressionSnapshot,
  resolveActiveRoleTitle,
  ROLE_LEVELS,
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

  const challenges = getDailyChallengesForDate('2026-12-14');
  assert.equal(challenges.length, 3);
  for (const c of challenges) {
    assert.equal(c.xpReward, 25);
    assert.equal(c.istDate, '2026-12-14');
  }
});
