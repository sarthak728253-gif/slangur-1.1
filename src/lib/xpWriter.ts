import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  WriteBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  buildUnlockedLevels,
  calculateLevelFromXp,
  computeUpdatedPeriodXp,
  CUSTOM_ROLE_UNLOCK_LEVEL,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  getRoleConfigForLevel,
  resolveActiveRoleTitle,
} from './xpLogic';
import { getSyncedNow } from './serverTime';
import { XpActivityType, XpProfile } from '../types/xp';

function toIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value) {
    return value;
  }
  return new Date().toISOString();
}

export function parseXpProfileDoc(id: string, d: Record<string, unknown>): XpProfile {
  const xp = typeof d.xp === 'number' && Number.isFinite(d.xp) ? Math.max(0, Math.floor(d.xp)) : 0;
  const level = calculateLevelFromXp(xp);
  const unlockedLevels = buildUnlockedLevels(
    level,
    Array.isArray(d.unlockedLevels) ? (d.unlockedLevels as number[]) : []
  );
  const defaultRole = getRoleConfigForLevel(level).defaultRole;
  const customRoleTitle =
    typeof d.customRoleTitle === 'string' && d.customRoleTitle.trim().length > 0
      ? d.customRoleTitle.trim()
      : null;

  return {
    uid: typeof d.uid === 'string' && d.uid ? d.uid : id,
    username: typeof d.username === 'string' && d.username ? d.username : 'member',
    avatarUrl: typeof d.avatarUrl === 'string' && d.avatarUrl ? d.avatarUrl : null,
    xp,
    level,
    unlockedLevels,
    defaultRole,
    customRoleTitle: level >= CUSTOM_ROLE_UNLOCK_LEVEL ? customRoleTitle : null,
    activeRoleTitle: resolveActiveRoleTitle(level, customRoleTitle),
    customRoleUnlocked: level >= CUSTOM_ROLE_UNLOCK_LEVEL,
    weeklyXp: typeof d.weeklyXp === 'number' ? Math.max(0, Math.floor(d.weeklyXp)) : 0,
    weeklyPeriodKey:
      typeof d.weeklyPeriodKey === 'string' && d.weeklyPeriodKey
        ? d.weeklyPeriodKey
        : getIstWeekKey(),
    monthlyXp: typeof d.monthlyXp === 'number' ? Math.max(0, Math.floor(d.monthlyXp)) : 0,
    monthlyPeriodKey:
      typeof d.monthlyPeriodKey === 'string' && d.monthlyPeriodKey
        ? d.monthlyPeriodKey
        : getIstMonthKey(),
    lastLoginRewardDate: typeof d.lastLoginRewardDate === 'string' ? d.lastLoginRewardDate : '',
    followersCount:
      typeof d.followersCount === 'number' ? Math.max(0, Math.floor(d.followersCount)) : 0,
    lifetimeUniqueFollowers:
      typeof d.lifetimeUniqueFollowers === 'number'
        ? Math.max(0, Math.floor(d.lifetimeUniqueFollowers))
        : 0,
    followingCount:
      typeof d.followingCount === 'number' ? Math.max(0, Math.floor(d.followingCount)) : 0,
    countsReconciled: d.countsReconciled === true,
    lastCelebratedLevel:
      typeof d.lastCelebratedLevel === 'number'
        ? Math.max(1, Math.min(level, Math.floor(d.lastCelebratedLevel)))
        : 1,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

export function buildInitialXpProfilePayload(
  uid: string,
  username: string,
  avatarUrl: string,
  now: Date = getSyncedNow()
) {
  return {
    uid,
    username,
    avatarUrl,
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
    lastLoginRewardDate: '',
    followersCount: 0,
    lifetimeUniqueFollowers: 0,
    followingCount: 0,
    lastFollowTargetUid: '',
    countsReconciled: true,
    lastCelebratedLevel: 1,
    lastEventId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildLegacyFollowedXpProfilePayload(
  uid: string,
  username: string,
  avatarUrl: string,
  now: Date = getSyncedNow()
) {
  return {
    ...buildInitialXpProfilePayload(uid, username, avatarUrl, now),
    followersCount: 1,
    lifetimeUniqueFollowers: 1,
    countsReconciled: false,
  };
}

export async function fetchFreshXpProfile(uid: string): Promise<XpProfile | null> {
  const snap = await getDoc(doc(db, 'xpProfiles', uid));
  if (!snap.exists()) return null;
  return parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>);
}

export async function ensureXpProfileExists(
  uid: string,
  username: string,
  avatarUrl: string | null | undefined,
  now: Date = getSyncedNow()
): Promise<XpProfile | null> {
  const ref = doc(db, 'xpProfiles', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>);
  }

  const safeAvatar = avatarUrl?.trim() || '';
  await setDoc(ref, buildInitialXpProfilePayload(uid, username, safeAvatar, now));
  const created = await getDoc(ref);
  if (!created.exists()) return null;
  return parseXpProfileDoc(created.id, created.data() as Record<string, unknown>);
}

export interface StageXpAwardOptions {
  targetProfile: XpProfile;
  actorUid: string;
  eventId: string;
  type: XpActivityType;
  amount: number;
  referenceId: string;
  reason: string;
  notificationTitle?: string;
  notificationMessage?: string;
  notificationKind?: 'xp' | 'milestone';
  notificationLinkTo?: string;
  skipXpNotification?: boolean;
  now?: Date;
}

export function stageXpAwardOnBatch(
  batch: WriteBatch,
  opts: StageXpAwardOptions
): { previousLevel: number; newLevel: number; nextXp: number } {
  const now = opts.now ?? getSyncedNow();
  const istDate = getIstDateKey(now);
  const updated = computeUpdatedPeriodXp(opts.targetProfile, opts.amount, now);

  // 1. Immutable deterministic event record
  batch.set(doc(db, 'xpEvents', opts.eventId), {
    eventId: opts.eventId,
    targetUid: opts.targetProfile.uid,
    actorUid: opts.actorUid,
    type: opts.type,
    amount: opts.amount,
    referenceId: opts.referenceId,
    istDate,
    createdAt: serverTimestamp(),
  });

  // 2. Atomic XP profile progression & IST leaderboard period counters
  batch.update(doc(db, 'xpProfiles', opts.targetProfile.uid), {
    xp: updated.xp,
    level: updated.level,
    unlockedLevels: updated.unlockedLevels,
    defaultRole: updated.defaultRole,
    activeRoleTitle: updated.activeRoleTitle,
    customRoleUnlocked: updated.customRoleUnlocked,
    weeklyXp: updated.weeklyXp,
    weeklyPeriodKey: updated.weeklyPeriodKey,
    monthlyXp: updated.monthlyXp,
    monthlyPeriodKey: updated.monthlyPeriodKey,
    lastLoginRewardDate:
      opts.type === 'daily_login' ? istDate : opts.targetProfile.lastLoginRewardDate,
    lastEventId: opts.eventId,
    updatedAt: serverTimestamp(),
  });

  // 3. Immutable user XP history transaction
  batch.set(doc(db, 'xpTransactions', opts.eventId), {
    uid: opts.targetProfile.uid,
    eventId: opts.eventId,
    type: opts.type,
    amount: opts.amount,
    reason: opts.reason.slice(0, 140),
    referenceId: opts.referenceId,
    createdAt: serverTimestamp(),
  });

  // 4. In-app XP or milestone notification (skip noisy low-value repeated events when desired)
  if (!opts.skipXpNotification && opts.notificationMessage) {
    const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    batch.set(doc(db, 'notifications', notifId), {
      uid: opts.targetProfile.uid,
      kind: opts.notificationKind ?? 'xp',
      title: (opts.notificationTitle ?? `+${opts.amount} XP Earned`).slice(0, 80),
      message: opts.notificationMessage.slice(0, 220),
      xpAmount: opts.amount,
      levelUnlocked: 0,
      linkTo: opts.notificationLinkTo ?? '/profile',
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  // 5. Level-up notification (+ special Level 4 custom role title unlock notification)
  if (updated.level > opts.targetProfile.level) {
    const newRoleCfg = getRoleConfigForLevel(updated.level);
    const lvlNotifId = `ntf_lvl_${opts.targetProfile.uid}_${updated.level}_${Date.now().toString(36)}`;
    batch.set(doc(db, 'notifications', lvlNotifId), {
      uid: opts.targetProfile.uid,
      kind: 'level_up',
      title: `Level ${updated.level} Unlocked — ${newRoleCfg.defaultRole}`,
      message: `Congratulations! You reached Level ${updated.level} (${newRoleCfg.defaultRole}) with ${updated.xp.toLocaleString()} XP.`,
      xpAmount: 0,
      levelUnlocked: updated.level,
      linkTo: '/profile',
      read: false,
      createdAt: serverTimestamp(),
    });

    if (
      opts.targetProfile.level < CUSTOM_ROLE_UNLOCK_LEVEL &&
      updated.level >= CUSTOM_ROLE_UNLOCK_LEVEL
    ) {
      const unlockNotifId = `ntf_role_${opts.targetProfile.uid}_${Date.now().toString(36)}`;
      batch.set(doc(db, 'notifications', unlockNotifId), {
        uid: opts.targetProfile.uid,
        kind: 'custom_role_unlock',
        title: 'Custom Role Title Unlocked!',
        message: 'You can now customize your role title on your profile.',
        xpAmount: 0,
        levelUnlocked: CUSTOM_ROLE_UNLOCK_LEVEL,
        linkTo: '/profile',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  }

  return {
    previousLevel: opts.targetProfile.level,
    newLevel: updated.level,
    nextXp: updated.xp,
  };
}
