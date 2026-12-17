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
  buildPrivateXpStateSeed,
  buildUnlockedLevels,
  calculateLevelFromXp,
  computeUpdatedPeriodXp,
  CUSTOM_ROLE_UNLOCK_LEVEL,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  getRoleConfigForLevel,
  makeXpNotificationIds,
  resolveActiveRoleTitle,
} from './xpLogic';
import { getSyncedNow } from './serverTime';
import { XpActivityType, XpPrivateState, XpProfile } from '../types/xp';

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
    isPublic: typeof d.isPublic === 'boolean' ? d.isPublic : undefined,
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

export function parseXpPrivateStateDoc(id: string, d: Record<string, unknown>): XpPrivateState {
  return {
    uid: typeof d.uid === 'string' && d.uid ? d.uid : id,
    lastLoginRewardDate: typeof d.lastLoginRewardDate === 'string' ? d.lastLoginRewardDate : '',
    lastCelebratedLevel:
      typeof d.lastCelebratedLevel === 'number'
        ? Math.max(1, Math.min(7, Math.floor(d.lastCelebratedLevel)))
        : 1,
    countsReconciled: d.countsReconciled === true,
    lastFollowTargetUid: typeof d.lastFollowTargetUid === 'string' ? d.lastFollowTargetUid : '',
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

export function buildInitialXpProfilePayload(
  uid: string,
  username: string,
  avatarUrl: string,
  now: Date = getSyncedNow(),
  _isPublic = true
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
  now: Date = getSyncedNow(),
  isPublic = true
) {
  return {
    ...buildInitialXpProfilePayload(uid, username, avatarUrl, now, isPublic),
    followersCount: 1,
    lifetimeUniqueFollowers: 1,
  };
}

export function buildInitialXpPrivateStatePayload(
  uid: string,
  opts?: {
    lastLoginRewardDate?: string;
    lastCelebratedLevel?: number;
    countsReconciled?: boolean;
  }
) {
  return {
    ...buildPrivateXpStateSeed(uid, opts),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildInitialXpAwardLockPayload(uid: string, lastEventId = '') {
  return {
    uid,
    lastEventId,
    updatedAt: serverTimestamp(),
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
  now: Date = getSyncedNow(),
  isPublic = true
): Promise<XpProfile | null> {
  const ref = doc(db, 'xpProfiles', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>);
  }

  const safeAvatar = avatarUrl?.trim() || '';
  await setDoc(ref, buildInitialXpProfilePayload(uid, username, safeAvatar, now, isPublic));
  const created = await getDoc(ref);
  if (!created.exists()) return null;
  return parseXpProfileDoc(created.id, created.data() as Record<string, unknown>);
}

export async function ensureXpPrivateStateExists(uid: string): Promise<XpPrivateState | null> {
  const stateRef = doc(db, 'profiles', uid, 'xpState', 'meta');
  const stateSnap = await getDoc(stateRef);
  if (stateSnap.exists()) {
    return parseXpPrivateStateDoc(stateSnap.id, stateSnap.data() as Record<string, unknown>);
  }

  const xpSnap = await getDoc(doc(db, 'xpProfiles', uid));
  if (!xpSnap.exists()) return null;
  const rawXp = xpSnap.data() as Record<string, unknown>;

  const lastLoginRewardDate =
    typeof rawXp.lastLoginRewardDate === 'string' ? rawXp.lastLoginRewardDate : '';
  const level = calculateLevelFromXp(typeof rawXp.xp === 'number' ? rawXp.xp : 0);
  const lastCelebratedLevel =
    typeof rawXp.lastCelebratedLevel === 'number'
      ? Math.max(1, Math.min(level, Math.floor(rawXp.lastCelebratedLevel)))
      : 1;
  const countsReconciled = rawXp.countsReconciled === true;

  await setDoc(
    stateRef,
    buildInitialXpPrivateStatePayload(uid, {
      lastLoginRewardDate,
      lastCelebratedLevel,
      countsReconciled,
    })
  );

  const created = await getDoc(stateRef);
  if (!created.exists()) return null;
  return parseXpPrivateStateDoc(created.id, created.data() as Record<string, unknown>);
}

export interface StageXpAwardOptions {
  targetProfile: XpProfile;
  actorUid: string;
  sharerUid?: string;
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
  const eventPayload: Record<string, unknown> = {
    eventId: opts.eventId,
    targetUid: opts.targetProfile.uid,
    actorUid: opts.actorUid,
    type: opts.type,
    amount: opts.amount,
    referenceId: opts.referenceId,
    istDate,
    createdAt: serverTimestamp(),
  };
  batch.set(doc(db, 'xpEvents', opts.eventId), eventPayload);

  // 2. Atomic XP profile progression, IST leaderboard period counters, and legacy lock field
  const xpProfileUpdate: Record<string, unknown> = {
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
    lastEventId: opts.eventId,
    updatedAt: serverTimestamp(),
  };
  if (opts.type === 'daily_login') {
    xpProfileUpdate.lastLoginRewardDate = istDate;
  }
  batch.update(doc(db, 'xpProfiles', opts.targetProfile.uid), xpProfileUpdate);

  // 5. Immutable user XP history transaction
  batch.set(doc(db, 'xpTransactions', opts.eventId), {
    uid: opts.targetProfile.uid,
    eventId: opts.eventId,
    type: opts.type,
    amount: opts.amount,
    reason: opts.reason.slice(0, 140),
    referenceId: opts.referenceId,
    createdAt: serverTimestamp(),
  });

  // 6. In-app XP or milestone notification (skip noisy low-value repeated events when desired)
  const { xpNotifId, levelUpNotifId, customRoleNotifId } = makeXpNotificationIds(opts.eventId);

  if (!opts.skipXpNotification && opts.notificationMessage) {
    batch.set(doc(db, 'notifications', xpNotifId), {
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

  // 7. Level-up notification (+ special Level 4 custom role title unlock notification)
  if (updated.level > opts.targetProfile.level) {
    const newRoleCfg = getRoleConfigForLevel(updated.level);
    batch.set(doc(db, 'notifications', levelUpNotifId), {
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
      batch.set(doc(db, 'notifications', customRoleNotifId), {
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
