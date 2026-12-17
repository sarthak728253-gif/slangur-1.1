import type {
  DailyChallengeDefinition,
  DailyChallengeType,
  LeaderboardPeriod,
  LevelUpCelebration,
  ProgressionSnapshot,
  RoleLevelConfig,
  XpActivityType,
  XpPrivateState,
  XpProfile,
} from '../types/xp.ts';

export const XP_REWARDS: Record<XpActivityType, number> = {
  publish_slang: 50,
  share_slang: 5,
  slang_shared: 10,
  raise_milestone: 20,
  daily_challenge: 25,
  daily_login: 5,
  follower_milestone: 20,
};

export const RAISE_MILESTONE_THRESHOLD = 10;
export const CUSTOM_ROLE_UNLOCK_LEVEL = 4;
export const CUSTOM_ROLE_UNLOCK_XP = 800;
export const CUSTOM_ROLE_MAX_LENGTH = 20;
export const CUSTOM_ROLE_MIN_LENGTH = 2;
export const FOLLOWER_MILESTONES = [10, 25, 50, 100, 250] as const;

export const ROLE_LEVELS: readonly RoleLevelConfig[] = [
  {
    level: 1,
    defaultRole: 'Newbie',
    requiredXp: 0,
    accent: 'paper',
    unlockNote: 'Fresh on the Slangur archive. Start publishing, raising, and sharing.',
  },
  {
    level: 2,
    defaultRole: 'Slang Explorer',
    requiredXp: 100,
    accent: 'mint',
    unlockNote: 'Spotting new phrases across timelines and campuses.',
  },
  {
    level: 3,
    defaultRole: 'Wordsmith',
    requiredXp: 300,
    accent: 'blue',
    unlockNote: 'Crafting sharp definitions that stick in group chats.',
  },
  {
    level: 4,
    defaultRole: 'Culture Contributor',
    requiredXp: 800,
    accent: 'acid',
    unlockNote: "You've earned the right to customize your Slangur identity!",
  },
  {
    level: 5,
    defaultRole: 'Trendsetter',
    requiredXp: 2000,
    accent: 'pink',
    unlockNote: 'Your vocabulary shapes what hits the front page.',
  },
  {
    level: 6,
    defaultRole: 'Slang Legend',
    requiredXp: 5000,
    accent: 'ink',
    unlockNote: 'A household handle across the Slangur community.',
  },
  {
    level: 7,
    defaultRole: 'Hall of Fame',
    requiredXp: 10000,
    accent: 'gold',
    unlockNote: 'Immortalized at the peak of Slangur culture.',
  },
] as const;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getRoleConfigForLevel(level: number): RoleLevelConfig {
  const clamped = Math.max(1, Math.min(ROLE_LEVELS.length, Math.floor(level)));
  return ROLE_LEVELS[clamped - 1];
}

export function calculateLevelFromXp(rawXp: number): number {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let matched = 1;
  for (const cfg of ROLE_LEVELS) {
    if (xp >= cfg.requiredXp) {
      matched = cfg.level;
    } else {
      break;
    }
  }
  return matched;
}

export function buildUnlockedLevels(level: number, existingUnlocked: number[] = []): number[] {
  const set = new Set<number>();
  for (const lvl of existingUnlocked) {
    if (Number.isInteger(lvl) && lvl >= 1 && lvl <= ROLE_LEVELS.length) {
      set.add(lvl);
    }
  }
  const highest = Math.max(1, Math.min(ROLE_LEVELS.length, Math.floor(level)));
  for (let i = 1; i <= highest; i += 1) {
    set.add(i);
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function getProgressionSnapshot(
  rawXp: number,
  existingUnlocked: number[] = []
): ProgressionSnapshot {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  const calculatedLevel = calculateLevelFromXp(xp);
  const unlockedLevels = buildUnlockedLevels(calculatedLevel, existingUnlocked);
  // Previously unlocked levels remain unlocked permanently
  const level = Math.max(calculatedLevel, unlockedLevels[unlockedLevels.length - 1] ?? 1);
  const currentCfg = getRoleConfigForLevel(level);
  const nextCfg = level < ROLE_LEVELS.length ? ROLE_LEVELS[level] : null;

  if (!nextCfg) {
    return {
      xp,
      level,
      defaultRole: currentCfg.defaultRole,
      currentLevelMinXp: currentCfg.requiredXp,
      nextLevel: null,
      xpIntoCurrentLevel: xp - currentCfg.requiredXp,
      xpSpanForCurrentLevel: 0,
      xpRemainingToNext: 0,
      progressPercent: 100,
      isMaxLevel: true,
      customRoleUnlocked: level >= CUSTOM_ROLE_UNLOCK_LEVEL,
      unlockedLevels,
    };
  }

  const span = Math.max(1, nextCfg.requiredXp - currentCfg.requiredXp);
  const into = Math.max(0, xp - currentCfg.requiredXp);
  const remaining = Math.max(0, nextCfg.requiredXp - xp);
  const percent = Math.max(0, Math.min(100, Math.round((into / span) * 100)));

  return {
    xp,
    level,
    defaultRole: currentCfg.defaultRole,
    currentLevelMinXp: currentCfg.requiredXp,
    nextLevel: nextCfg,
    xpIntoCurrentLevel: into,
    xpSpanForCurrentLevel: span,
    xpRemainingToNext: remaining,
    progressPercent: percent,
    isMaxLevel: false,
    customRoleUnlocked: level >= CUSTOM_ROLE_UNLOCK_LEVEL,
    unlockedLevels,
  };
}

export function resolveActiveRoleTitle(
  level: number,
  customRoleTitle: string | null | undefined
): string {
  const defaultRole = getRoleConfigForLevel(level).defaultRole;
  if (level < CUSTOM_ROLE_UNLOCK_LEVEL) {
    return defaultRole;
  }
  const cleaned = (customRoleTitle ?? '').trim();
  return cleaned.length > 0 ? cleaned : defaultRole;
}

// --- Indian Standard Time (Asia/Kolkata, UTC+05:30 fixed, no DST) ---

function getIstShiftedDate(date: Date = new Date()): Date {
  return new Date(date.getTime() + IST_OFFSET_MS);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getIstDateKey(date: Date = new Date()): string {
  const ist = getIstShiftedDate(date);
  return `${ist.getUTCFullYear()}-${pad2(ist.getUTCMonth() + 1)}-${pad2(ist.getUTCDate())}`;
}

export function getIstMonthKey(date: Date = new Date()): string {
  const ist = getIstShiftedDate(date);
  return `${ist.getUTCFullYear()}-${pad2(ist.getUTCMonth() + 1)}`;
}

/**
 * ISO-8601 Monday-start week key calculated strictly in IST (Asia/Kolkata).
 * Example: "2026-W50"
 */
export function getIstWeekKey(date: Date = new Date()): string {
  const ist = getIstShiftedDate(date);
  const dayStartUtc = new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate())
  );
  // ISO day of week: Monday = 1 ... Sunday = 7
  const isoDay = dayStartUtc.getUTCDay() || 7;
  // Move to Thursday of the same ISO week to determine the ISO week-year
  dayStartUtc.setUTCDate(dayStartUtc.getUTCDate() + 4 - isoDay);
  const weekYear = dayStartUtc.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const diffDays = Math.floor((dayStartUtc.getTime() - yearStart.getTime()) / 86400000);
  const weekNo = Math.ceil((diffDays + 1) / 7);
  return `${weekYear}-W${pad2(weekNo)}`;
}

export function computeUpdatedPeriodXp(
  currentProfile: Pick<
    XpProfile,
    'xp' | 'level' | 'unlockedLevels' | 'customRoleTitle' | 'weeklyXp' | 'weeklyPeriodKey' | 'monthlyXp' | 'monthlyPeriodKey'
  >,
  deltaXp: number,
  now: Date = new Date()
): {
  xp: number;
  level: number;
  unlockedLevels: number[];
  defaultRole: string;
  activeRoleTitle: string;
  customRoleUnlocked: boolean;
  weeklyXp: number;
  weeklyPeriodKey: string;
  monthlyXp: number;
  monthlyPeriodKey: string;
} {
  const safeDelta = Math.max(0, Math.floor(deltaXp));
  const nextXp = Math.max(0, currentProfile.xp) + safeDelta;
  const snapshot = getProgressionSnapshot(nextXp, currentProfile.unlockedLevels);
  const weekKey = getIstWeekKey(now);
  const monthKey = getIstMonthKey(now);

  const nextWeeklyXp =
    currentProfile.weeklyPeriodKey === weekKey
      ? Math.max(0, currentProfile.weeklyXp) + safeDelta
      : safeDelta;

  const nextMonthlyXp =
    currentProfile.monthlyPeriodKey === monthKey
      ? Math.max(0, currentProfile.monthlyXp) + safeDelta
      : safeDelta;

  return {
    xp: nextXp,
    level: snapshot.level,
    unlockedLevels: snapshot.unlockedLevels,
    defaultRole: snapshot.defaultRole,
    activeRoleTitle: resolveActiveRoleTitle(snapshot.level, currentProfile.customRoleTitle),
    customRoleUnlocked: snapshot.customRoleUnlocked,
    weeklyXp: nextWeeklyXp,
    weeklyPeriodKey: weekKey,
    monthlyXp: nextMonthlyXp,
    monthlyPeriodKey: monthKey,
  };
}

export function getLeaderboardScoreForPeriod(
  profile: XpProfile,
  period: LeaderboardPeriod,
  now: Date = new Date()
): number {
  if (period === 'all-time') {
    return Math.max(0, profile.xp);
  }
  if (period === 'weekly') {
    const currentWeek = getIstWeekKey(now);
    return profile.weeklyPeriodKey === currentWeek ? Math.max(0, profile.weeklyXp) : 0;
  }
  const currentMonth = getIstMonthKey(now);
  return profile.monthlyPeriodKey === currentMonth ? Math.max(0, profile.monthlyXp) : 0;
}

// --- Custom Role Title Validation (Shared by Client & Express Server) ---

const PROFANITY_BLOCKLIST = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'pussy',
  'slut',
  'whore',
  'faggot',
  'nigger',
  'nigga',
  'retard',
  'kike',
  'chink',
  'rape',
  'nazi',
  'hitler',
  'porn',
  'cock',
];

const IMPERSONATION_BLOCKLIST = [
  'admin',
  'administrator',
  'moderator',
  'staff',
  'official',
  'slangur',
  'founder',
  'owner',
  'system',
  'support',
  'verified',
  'developer',
  'superadmin',
  'mod',
];

const SAFE_ROLE_TITLE_REGEX = /^[a-zA-Z0-9 .'\-&!]+$/;

export interface CustomRoleValidationResult {
  valid: boolean;
  sanitized: string;
  error?: string;
}

export function validateCustomRoleTitle(rawTitle: string): CustomRoleValidationResult {
  const collapsed = rawTitle.trim().replace(/\s+/g, ' ');

  if (!collapsed) {
    return { valid: false, sanitized: '', error: 'Enter a custom role title or restore default.' };
  }
  if (collapsed.length < CUSTOM_ROLE_MIN_LENGTH) {
    return {
      valid: false,
      sanitized: collapsed,
      error: `Role title must be at least ${CUSTOM_ROLE_MIN_LENGTH} characters.`,
    };
  }
  if (collapsed.length > CUSTOM_ROLE_MAX_LENGTH) {
    return {
      valid: false,
      sanitized: collapsed,
      error: `Role title cannot exceed ${CUSTOM_ROLE_MAX_LENGTH} characters.`,
    };
  }
  if (/[<>/{}()\\;`"]/.test(collapsed) || /script|javascript:|onerror|onload/i.test(collapsed)) {
    return {
      valid: false,
      sanitized: collapsed,
      error: 'HTML, scripts, and special code symbols are not allowed.',
    };
  }
  if (!SAFE_ROLE_TITLE_REGEX.test(collapsed)) {
    return {
      valid: false,
      sanitized: collapsed,
      error: 'Use only letters, numbers, spaces, and basic punctuation (- . \' & !).',
    };
  }

  const lower = collapsed.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, '');
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);

  for (const banned of PROFANITY_BLOCKLIST) {
    if (tokens.includes(banned) || compact.includes(banned)) {
      return {
        valid: false,
        sanitized: collapsed,
        error: 'Please keep your custom role title clean and respectful.',
      };
    }
  }

  for (const reserved of IMPERSONATION_BLOCKLIST) {
    if (tokens.includes(reserved) || (reserved.length >= 5 && compact.includes(reserved))) {
      return {
        valid: false,
        sanitized: collapsed,
        error: 'Role titles cannot impersonate Slangur admins, moderators, or official staff.',
      };
    }
  }

  return { valid: true, sanitized: collapsed };
}

// --- Deterministic Event IDs & Extensible Daily Challenges ---

export function makePublishEventId(slangId: string): string {
  return `publish_${slangId}`;
}

export function makeShareEventId(slangId: string, sharerUid: string): string {
  return `share_${slangId}_${sharerUid}`;
}

export function makeCreatorShareEventId(slangId: string, sharerUid: string): string {
  return `creator_share_${slangId}_${sharerUid}`;
}

export function makeRaiseMilestoneEventId(slangId: string): string {
  return `raise_milestone_${slangId}`;
}

export function makeDailyLoginEventId(uid: string, istDateKey: string): string {
  return `daily_login_${uid}_${istDateKey}`;
}

export function makeDailyChallengeEventId(
  challengeType: DailyChallengeType,
  istDateKey: string,
  uid: string
): string {
  return `challenge_${challengeType}_${istDateKey}_${uid}`;
}

export function makeFollowerMilestoneEventId(targetUid: string, milestone: number): string {
  return `follower_milestone_${targetUid}_${milestone}`;
}

export function getNextEligibleFollowerMilestone(
  lifetimeUniqueFollowers: number,
  claimedMilestones: ReadonlySet<number>
): number | null {
  for (const m of FOLLOWER_MILESTONES) {
    if (lifetimeUniqueFollowers >= m && !claimedMilestones.has(m)) {
      return m;
    }
  }
  return null;
}

export function getCrossedFollowerMilestone(
  prevLifetimeUnique: number,
  nextLifetimeUnique: number
): number | null {
  for (let i = FOLLOWER_MILESTONES.length - 1; i >= 0; i -= 1) {
    const m = FOLLOWER_MILESTONES[i];
    if (prevLifetimeUnique < m && nextLifetimeUnique >= m) {
      return m;
    }
  }
  return null;
}

export function makeXpNotificationIds(eventId: string): {
  xpNotifId: string;
  levelUpNotifId: string;
  customRoleNotifId: string;
} {
  return {
    xpNotifId: `ntf_xp_${eventId}`,
    levelUpNotifId: `ntf_lvl_${eventId}`,
    customRoleNotifId: `ntf_role_${eventId}`,
  };
}

export function getEligibleFollowerMilestones(
  lifetimeUniqueFollowers: number,
  claimedEventIds: ReadonlySet<string>,
  targetUid: string
): number[] {
  if (!targetUid || lifetimeUniqueFollowers < FOLLOWER_MILESTONES[0]) {
    return [];
  }
  return FOLLOWER_MILESTONES.filter(
    (m) =>
      lifetimeUniqueFollowers >= m &&
      !claimedEventIds.has(makeFollowerMilestoneEventId(targetUid, m))
  );
}

export interface SelfClaimSlangCandidateInput {
  id: string;
  term: string;
  slug: string;
  uniqueRaisesCount: number;
  sharerUids: string[];
}

export type SelfClaimCandidate =
  | {
      type: 'follower_milestone';
      eventId: string;
      milestone: number;
      amount: number;
    }
  | {
      type: 'raise_milestone';
      eventId: string;
      slangId: string;
      term: string;
      slug: string;
      amount: number;
    }
  | {
      type: 'slang_shared';
      eventId: string;
      slangId: string;
      sharerUid: string;
      term: string;
      slug: string;
      amount: number;
    };

export function collectSelfClaimCandidates(input: {
  uid: string;
  lifetimeUniqueFollowers: number;
  slangs: readonly SelfClaimSlangCandidateInput[];
  claimedEventIds: ReadonlySet<string>;
}): SelfClaimCandidate[] {
  const candidates: SelfClaimCandidate[] = [];
  const seenEvents = new Set<string>();

  for (const m of getEligibleFollowerMilestones(
    input.lifetimeUniqueFollowers,
    input.claimedEventIds,
    input.uid
  )) {
    const eventId = makeFollowerMilestoneEventId(input.uid, m);
    if (!seenEvents.has(eventId)) {
      seenEvents.add(eventId);
      candidates.push({
        type: 'follower_milestone',
        eventId,
        milestone: m,
        amount: XP_REWARDS.follower_milestone,
      });
    }
  }

  for (const slang of input.slangs) {
    if (slang.uniqueRaisesCount >= RAISE_MILESTONE_THRESHOLD) {
      const eventId = makeRaiseMilestoneEventId(slang.id);
      if (!input.claimedEventIds.has(eventId) && !seenEvents.has(eventId)) {
        seenEvents.add(eventId);
        candidates.push({
          type: 'raise_milestone',
          eventId,
          slangId: slang.id,
          term: slang.term,
          slug: slang.slug,
          amount: XP_REWARDS.raise_milestone,
        });
      }
    }

    for (const sharerUid of slang.sharerUids) {
      if (!sharerUid || sharerUid === input.uid) continue;
      const eventId = makeCreatorShareEventId(slang.id, sharerUid);
      if (!input.claimedEventIds.has(eventId) && !seenEvents.has(eventId)) {
        seenEvents.add(eventId);
        candidates.push({
          type: 'slang_shared',
          eventId,
          slangId: slang.id,
          sharerUid,
          term: slang.term,
          slug: slang.slug,
          amount: XP_REWARDS.slang_shared,
        });
      }
    }
  }

  return candidates;
}

export const MAX_SELF_CLAIM_CACHE_IDS = 20000;

export function isSelfClaimRelevantEventId(eventId: string): boolean {
  return (
    eventId.startsWith('follower_milestone_') ||
    eventId.startsWith('raise_milestone_') ||
    eventId.startsWith('creator_share_')
  );
}

export function serializeClaimedEventIdsForStorage(
  ids: ReadonlySet<string> | readonly string[],
  maxEntries: number = MAX_SELF_CLAIM_CACHE_IDS
): string[] {
  const safeMax = Math.max(1, Math.floor(maxEntries));
  const milestones: string[] = [];
  const otherSelfClaims: string[] = [];
  const seen = new Set<string>();

  for (const id of ids) {
    if (typeof id !== 'string' || !id || seen.has(id) || !isSelfClaimRelevantEventId(id)) {
      continue;
    }
    seen.add(id);
    if (id.startsWith('follower_milestone_')) {
      milestones.push(id);
    } else {
      otherSelfClaims.push(id);
    }
  }

  const remainingBudget = Math.max(0, safeMax - milestones.length);
  const keptOthers =
    otherSelfClaims.length > remainingBudget
      ? otherSelfClaims.slice(-remainingBudget)
      : otherSelfClaims;

  return [...milestones, ...keptOthers];
}

export function persistClaimedEventIdsWithQuotaFallback(
  storage: { setItem: (key: string, value: string) => void },
  storageKey: string,
  ids: ReadonlySet<string> | readonly string[],
  maxEntries: number = MAX_SELF_CLAIM_CACHE_IDS
): string[] {
  let limit = Math.max(500, Math.floor(maxEntries));
  while (limit >= 500) {
    const candidate = serializeClaimedEventIdsForStorage(ids, limit);
    try {
      storage.setItem(storageKey, JSON.stringify(candidate));
      return candidate;
    } catch {
      if (limit <= 500) {
        return [];
      }
      limit = Math.max(500, Math.floor(limit / 2));
    }
  }
  return [];
}

export interface SelfClaimScanDiagnostics {
  eventsScanned: number;
  eventsTruncated: boolean;
  eventsReadFailed?: boolean;
  resumedFromEventCursor: string | null;
  nextEventCursor: string | null;
  slangsScanned: number;
  slangsTruncated: boolean;
  slangsReadFailed?: boolean;
  resumedFromSlangCursor: string | null;
  nextSlangCursor: string | null;
  sharersScanned: number;
  truncatedSharerSlangIds: string[];
  sharersTruncatedCount: number;
  sharersReadFailedSlangIds?: string[];
  sharersReadFailedCount?: number;
  completedFullSlangPass: boolean;
}

export interface SelfClaimPaginationCheckpoint {
  nextEventIdCursor: string | null;
  nextSlangIdCursor: string | null;
  nextSharerCursorBySlangId: Record<string, string>;
  updatedAt: string;
}

export interface SelfClaimCheckpointAdvanceInput {
  eventsTruncated: boolean;
  eventsFailed?: boolean;
  lastEventId: string | null;
  slangsTruncated: boolean;
  slangsFailed?: boolean;
  lastSlangId: string | null;
  processedSlangIds: readonly string[];
  truncatedSharerCursorBySlangId: Readonly<Record<string, string>>;
  failedSharerSlangIds?: readonly string[];
  lastSharerCursorBySlangId?: Readonly<Record<string, string>>;
  nowIso?: string;
}

const MAX_SHARER_CHECKPOINT_ENTRIES = 200;

export function createEmptySelfClaimCheckpoint(): SelfClaimPaginationCheckpoint {
  return {
    nextEventIdCursor: null,
    nextSlangIdCursor: null,
    nextSharerCursorBySlangId: {},
    updatedAt: '',
  };
}

export function advanceSelfClaimCheckpoint(
  prev: SelfClaimPaginationCheckpoint | null | undefined,
  scan: SelfClaimCheckpointAdvanceInput
): SelfClaimPaginationCheckpoint {
  const prevSharers = prev?.nextSharerCursorBySlangId ?? {};
  const nextSharers: Record<string, string> = {
    ...prevSharers,
  };
  const failedSharerSet = new Set(scan.failedSharerSlangIds ?? []);

  for (const slangId of scan.processedSlangIds) {
    const truncatedCursor = scan.truncatedSharerCursorBySlangId[slangId];
    if (truncatedCursor) {
      nextSharers[slangId] = truncatedCursor;
    } else if (failedSharerSet.has(slangId)) {
      const partialCursor = scan.lastSharerCursorBySlangId?.[slangId];
      if (partialCursor) {
        nextSharers[slangId] = partialCursor;
      } else if (prevSharers[slangId]) {
        nextSharers[slangId] = prevSharers[slangId];
      }
    } else {
      delete nextSharers[slangId];
    }
  }

  // Bound stored per-slang sharer cursors to keep localStorage compact
  const boundedEntries = Object.entries(nextSharers).slice(-MAX_SHARER_CHECKPOINT_ENTRIES);

  const nextEventIdCursor =
    scan.eventsTruncated || scan.eventsFailed
      ? scan.lastEventId || prev?.nextEventIdCursor || null
      : null;

  const nextSlangIdCursor =
    scan.slangsTruncated || scan.slangsFailed
      ? scan.lastSlangId || prev?.nextSlangIdCursor || null
      : null;

  return {
    nextEventIdCursor,
    nextSlangIdCursor,
    nextSharerCursorBySlangId: Object.fromEntries(boundedEntries),
    updatedAt: scan.nowIso ?? new Date().toISOString(),
  };
}

export function formatSelfClaimTruncationWarnings(diag: SelfClaimScanDiagnostics): string[] {
  const warnings: string[] = [];
  if (diag.eventsTruncated) {
    warnings.push(
      `xpEvents scan reached cap (${diag.eventsScanned} events); checkpoint saved at ${diag.nextEventCursor ?? 'end'} for next pass.`
    );
  }
  if (diag.eventsReadFailed) {
    warnings.push(
      `xpEvents scan interrupted by a read error after ${diag.eventsScanned} events; cursor ${diag.nextEventCursor ?? 'start'} preserved.`
    );
  }
  if (diag.slangsTruncated) {
    warnings.push(
      `Creator slang scan reached cap (${diag.slangsScanned} slangs); checkpoint saved at ${diag.nextSlangCursor ?? 'end'} for next pass.`
    );
  }
  if (diag.slangsReadFailed) {
    warnings.push(
      `Creator slang scan interrupted by a read error after ${diag.slangsScanned} slangs; cursor ${diag.nextSlangCursor ?? 'start'} preserved.`
    );
  }
  if (diag.sharersTruncatedCount > 0) {
    const previewIds = diag.truncatedSharerSlangIds.slice(0, 5).join(', ');
    const suffix =
      diag.truncatedSharerSlangIds.length > 5
        ? ` (+${diag.truncatedSharerSlangIds.length - 5} more)`
        : '';
    warnings.push(
      `uniqueSharers scan reached cap on ${diag.sharersTruncatedCount} slang(s) [${previewIds}${suffix}]; per-slang cursors saved for resume.`
    );
  }
  if ((diag.sharersReadFailedCount ?? 0) > 0) {
    const failedIds = diag.sharersReadFailedSlangIds ?? [];
    const previewIds = failedIds.slice(0, 5).join(', ');
    const suffix = failedIds.length > 5 ? ` (+${failedIds.length - 5} more)` : '';
    warnings.push(
      `uniqueSharers scan failed on ${diag.sharersReadFailedCount} slang(s) [${previewIds}${suffix}]; existing cursors preserved and pass marked incomplete.`
    );
  }
  return warnings;
}

interface ChallengeTemplate {
  type: DailyChallengeType;
  title: string;
  description: string;
  actionLabel: string;
  actionTo: string;
}

const DAILY_CHALLENGE_TEMPLATES: readonly ChallengeTemplate[] = [
  {
    type: 'daily_publish',
    title: 'Drop a Fresh Term',
    description: 'Publish 1 new slang entry to the live Slangur archive today (IST).',
    actionLabel: 'Publish a word',
    actionTo: '/submit',
  },
  {
    type: 'daily_share',
    title: 'Spread the Culture',
    description: 'Share any community slang entry using Slangur’s Share button today (IST).',
    actionLabel: 'Explore slang',
    actionTo: '/explore',
  },
  {
    type: 'daily_discuss',
    title: 'Join the Conversation',
    description: 'Post a comment or reply on any slang entry today (IST).',
    actionLabel: 'Browse entries',
    actionTo: '/explore',
  },
] as const;

export function getDailyChallengesForDate(istDateKey: string): DailyChallengeDefinition[] {
  return DAILY_CHALLENGE_TEMPLATES.map((tpl) => ({
    type: tpl.type,
    id: `${tpl.type}_${istDateKey}`,
    istDate: istDateKey,
    title: tpl.title,
    description: tpl.description,
    xpReward: XP_REWARDS.daily_challenge,
    actionLabel: tpl.actionLabel,
    actionTo: tpl.actionTo,
  }));
}

export function formatIstTimestamp(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function buildPublicXpProfileSeed(
  uid: string,
  username: string,
  avatarUrl: string,
  now: Date = new Date(),
  isPublic = true
) {
  return {
    uid,
    username,
    avatarUrl,
    isPublic,
    xp: 0,
    level: 1,
    unlockedLevels: [1],
    defaultRole: 'Newbie',
    customRoleTitle: '',
    activeRoleTitle: 'Newbie',
    customRoleUnlocked: false,
    weeklyXp: 0,
    weeklyPeriodKey: getIstWeekKey(now),
    monthlyXp: 0,
    monthlyPeriodKey: getIstMonthKey(now),
    followersCount: 0,
    lifetimeUniqueFollowers: 0,
    followingCount: 0,
  };
}

export function buildPrivateXpStateSeed(
  uid: string,
  opts?: {
    lastLoginRewardDate?: string;
    lastCelebratedLevel?: number;
    countsReconciled?: boolean;
  }
) {
  return {
    uid,
    lastLoginRewardDate: opts?.lastLoginRewardDate ?? '',
    lastCelebratedLevel: opts?.lastCelebratedLevel ?? 1,
    countsReconciled: opts?.countsReconciled ?? true,
    lastFollowTargetUid: '',
  };
}

export function resolveEffectivePrivateState(
  xpState: XpPrivateState | null | undefined,
  legacyProfile: Pick<
    XpProfile,
    'lastLoginRewardDate' | 'lastCelebratedLevel' | 'countsReconciled'
  > | null | undefined
): {
  lastLoginRewardDate: string;
  lastCelebratedLevel: number;
  countsReconciled: boolean;
} {
  if (xpState) {
    return {
      lastLoginRewardDate: xpState.lastLoginRewardDate,
      lastCelebratedLevel: xpState.lastCelebratedLevel,
      countsReconciled: xpState.countsReconciled,
    };
  }
  return {
    lastLoginRewardDate: legacyProfile?.lastLoginRewardDate ?? '',
    lastCelebratedLevel: legacyProfile?.lastCelebratedLevel ?? 0,
    countsReconciled: Boolean(legacyProfile?.countsReconciled),
  };
}

export function evaluateLevelUpCelebration(input: {
  xpStateLoaded: boolean;
  xpProfile: Pick<XpProfile, 'level' | 'xp'> | null | undefined;
  lastCelebratedLevel: number;
}): LevelUpCelebration | null {
  if (!input.xpStateLoaded || !input.xpProfile) return null;
  const { level, xp } = input.xpProfile;
  const { lastCelebratedLevel } = input;
  if (!level || !lastCelebratedLevel) return null;
  if (level <= lastCelebratedLevel || level <= 1) return null;

  const cfg = getRoleConfigForLevel(level);
  return {
    previousLevel: lastCelebratedLevel,
    newLevel: level,
    defaultRole: cfg.defaultRole,
    requiredXp: cfg.requiredXp,
    totalXp: xp,
    unlockedCustomTitle:
      lastCelebratedLevel < CUSTOM_ROLE_UNLOCK_LEVEL && level >= CUSTOM_ROLE_UNLOCK_LEVEL,
  };
}
