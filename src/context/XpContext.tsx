import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  CUSTOM_ROLE_UNLOCK_LEVEL,
  FOLLOWER_MILESTONES,
  getDailyChallengesForDate,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  getLeaderboardScoreForPeriod,
  getNextEligibleFollowerMilestone,
  getRoleConfigForLevel,
  makeCreatorShareEventId,
  makeDailyChallengeEventId,
  makeDailyLoginEventId,
  makeFollowerMilestoneEventId,
  makeShareEventId,
  resolveActiveRoleTitle,
  validateCustomRoleTitle,
  XP_REWARDS,
} from '../lib/xpLogic';
import { getSyncedNow, syncServerTime } from '../lib/serverTime';
import {
  ensureXpProfileExists,
  parseXpProfileDoc,
  stageXpAwardOnBatch,
} from '../lib/xpWriter';
import { SlangEntry, UserProfile } from '../types/slang';
import {
  DailyChallengeStatus,
  DailyChallengeType,
  LeaderboardPeriod,
  LeaderboardRow,
  LevelUpCelebration,
  UserNotification,
  XpActivityType,
  XpProfile,
  XpTransaction,
} from '../types/xp';
import { useSlang } from './SlangContext';

interface XpContextValue {
  ownXpProfile: XpProfile | null;
  xpProfilesByUid: Record<string, XpProfile>;
  xpTransactions: XpTransaction[];
  notifications: UserNotification[];
  unreadNotificationsCount: number;
  dailyChallenges: DailyChallengeStatus[];
  challengesLoading: boolean;
  activeCelebration: LevelUpCelebration | null;
  istDateKey: string;
  istWeekKey: string;
  istMonthKey: string;
  getXpProfileByUid: (uid: string | undefined) => XpProfile | null;
  getXpProfileByUsername: (username: string | undefined) => XpProfile | null;
  dismissCelebration: () => Promise<void>;
  recordSlangShare: (entry: SlangEntry) => Promise<{
    sharerAwarded: boolean;
    creatorAwarded: boolean;
  }>;
  claimDailyChallenge: (type: DailyChallengeType) => Promise<{ ok: boolean; error?: string }>;
  refreshDailyChallenges: () => Promise<void>;
  saveCustomRoleTitle: (rawTitle: string | null) => Promise<{ ok: boolean; error?: string }>;
  checkIsFollowing: (targetUid: string) => Promise<boolean>;
  toggleFollowUser: (targetProfile: UserProfile) => Promise<{
    ok: boolean;
    following: boolean;
    error?: string;
  }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  fetchLeaderboard: (period: LeaderboardPeriod) => Promise<{
    rows: LeaderboardRow[];
    currentUserRow: LeaderboardRow | null;
    outsideTop100: boolean;
  }>;
}

const XpContext = createContext<XpContextValue | null>(null);

function toIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value) return value;
  return new Date().toISOString();
}

export function XpProvider({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, currentUser, cloudEntries, openAuthModal } = useSlang();

  const [ownXpProfile, setOwnXpProfile] = useState<XpProfile | null>(null);
  const [publicXpProfiles, setPublicXpProfiles] = useState<XpProfile[]>([]);
  const [xpTransactions, setXpTransactions] = useState<XpTransaction[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [dailyChallenges, setDailyChallenges] = useState<DailyChallengeStatus[]>([]);
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [activeCelebration, setActiveCelebration] = useState<LevelUpCelebration | null>(null);

  const [timeSynced, setTimeSynced] = useState(false);

  const initInFlightRef = useRef<string | null>(null);
  const loginClaimAttemptedRef = useRef<string | null>(null);

  const getNow = useCallback(() => getSyncedNow(), []);

  const istDateKey = useMemo(() => getIstDateKey(getNow()), [getNow, timeSynced]);
  const istWeekKey = useMemo(() => getIstWeekKey(getNow()), [getNow, timeSynced]);
  const istMonthKey = useMemo(() => getIstMonthKey(getNow()), [getNow, timeSynced]);

  // Sync mild clock offset from /api/xp/meta once on mount
  useEffect(() => {
    let cancelled = false;
    void syncServerTime().then(() => {
      if (!cancelled) {
        setTimeSynced(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 1. Subscribe to public top 100 XP profiles (for role badges everywhere + all-time leaderboard)
  useEffect(() => {
    const q = query(collection(db, 'xpProfiles'), orderBy('xp', 'desc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((snap) =>
          parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>)
        );
        setPublicXpProfiles(list);
      },
      () => {
        // Gracefully ignore transient offline errors
      }
    );
    return unsub;
  }, []);

  const uid = firebaseUser?.uid ?? null;

  // 2. Subscribe to own XP profile, XP history transactions, and in-app notifications
  useEffect(() => {
    if (!authReady || !uid) {
      setOwnXpProfile(null);
      setXpTransactions([]);
      setNotifications([]);
      setDailyChallenges([]);
      setActiveCelebration(null);
      initInFlightRef.current = null;
      loginClaimAttemptedRef.current = null;
      return;
    }

    const unsubOwnXp = onSnapshot(
      doc(db, 'xpProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setOwnXpProfile(parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>));
        } else {
          setOwnXpProfile(null);
        }
      },
      () => {
        // Handled by initialization effect
      }
    );

    const unsubTx = onSnapshot(
      query(collection(db, 'xpTransactions'), where('uid', '==', uid), limit(100)),
      (snapshot) => {
        const list: XpTransaction[] = snapshot.docs
          .map((snap) => {
            const d = snap.data();
            return {
              id: snap.id,
              uid: String(d.uid ?? uid),
              eventId: String(d.eventId ?? snap.id),
              type: (d.type as XpActivityType) ?? 'daily_login',
              amount: typeof d.amount === 'number' ? d.amount : 0,
              reason: String(d.reason ?? ''),
              referenceId: String(d.referenceId ?? ''),
              createdAt: toIso(d.createdAt),
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        setXpTransactions(list);
      },
      () => {
        // Non-fatal
      }
    );

    const unsubNotif = onSnapshot(
      query(collection(db, 'notifications'), where('uid', '==', uid), limit(50)),
      (snapshot) => {
        const list: UserNotification[] = snapshot.docs
          .map((snap) => {
            const d = snap.data();
            return {
              id: snap.id,
              uid: String(d.uid ?? uid),
              kind: (d.kind as UserNotification['kind']) ?? 'xp',
              title: String(d.title ?? ''),
              message: String(d.message ?? ''),
              xpAmount: typeof d.xpAmount === 'number' ? d.xpAmount : 0,
              levelUnlocked: typeof d.levelUnlocked === 'number' ? d.levelUnlocked : 0,
              linkTo: typeof d.linkTo === 'string' && d.linkTo ? d.linkTo : '/profile',
              read: Boolean(d.read),
              createdAt: toIso(d.createdAt),
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        setNotifications(list);
      },
      () => {
        // Non-fatal
      }
    );

    return () => {
      unsubOwnXp();
      unsubTx();
      unsubNotif();
    };
  }, [authReady, uid]);

  // 3. Auto-initialize XP profile (for pre-existing accounts) + claim once-per-IST-day login (+5 XP)
  useEffect(() => {
    if (!authReady || !timeSynced || !uid || !currentUser || !firebaseUser?.emailVerified) return;

    const todayKey = getIstDateKey(getNow());
    const claimGuardKey = `${uid}_${todayKey}`;
    if (loginClaimAttemptedRef.current === claimGuardKey) return;
    if (initInFlightRef.current === claimGuardKey) return;

    initInFlightRef.current = claimGuardKey;
    let cancelled = false;

    const run = async () => {
      try {
        const now = getNow();
        const xpProf = await ensureXpProfileExists(
          uid,
          currentUser.username,
          currentUser.avatarUrl,
          now
        );
        if (cancelled || !xpProf) return;

        // Check if daily login already claimed for today (IST)
        if (xpProf.lastLoginRewardDate === todayKey) {
          loginClaimAttemptedRef.current = claimGuardKey;
          return;
        }

        const loginEventId = makeDailyLoginEventId(uid, todayKey);
        const existingLoginEvent = await getDoc(doc(db, 'xpEvents', loginEventId));
        if (cancelled) return;
        if (existingLoginEvent.exists()) {
          loginClaimAttemptedRef.current = claimGuardKey;
          return;
        }

        const batch = writeBatch(db);
        stageXpAwardOnBatch(batch, {
          targetProfile: xpProf,
          actorUid: uid,
          eventId: loginEventId,
          type: 'daily_login',
          amount: XP_REWARDS.daily_login,
          referenceId: todayKey,
          reason: `Daily login (${todayKey} IST)`,
          notificationTitle: '+5 XP — Daily Login',
          notificationMessage: 'Welcome back to Slangur! You earned +5 XP for your daily login.',
          notificationKind: 'xp',
          notificationLinkTo: '/profile',
          now: getNow(),
        });

        await batch.commit();
        loginClaimAttemptedRef.current = claimGuardKey;
      } catch (err) {
        // Concurrent multi-tab races are deduplicated by Firestore rules; surface unexpected issues in dev logs
        console.warn('Daily login XP claim skipped:', err);
        loginClaimAttemptedRef.current = claimGuardKey;
      } finally {
        if (initInFlightRef.current === claimGuardKey) {
          initInFlightRef.current = null;
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [authReady, timeSynced, uid, currentUser, firebaseUser?.emailVerified, getNow]);

  // 4. Detect level-up transitions and trigger celebration modal once per level
  useEffect(() => {
    if (!ownXpProfile) return;
    if (ownXpProfile.level > ownXpProfile.lastCelebratedLevel && ownXpProfile.level > 1) {
      const cfg = getRoleConfigForLevel(ownXpProfile.level);
      setActiveCelebration({
        previousLevel: ownXpProfile.lastCelebratedLevel,
        newLevel: ownXpProfile.level,
        defaultRole: cfg.defaultRole,
        requiredXp: cfg.requiredXp,
        totalXp: ownXpProfile.xp,
        unlockedCustomTitle:
          ownXpProfile.lastCelebratedLevel < CUSTOM_ROLE_UNLOCK_LEVEL &&
          ownXpProfile.level >= CUSTOM_ROLE_UNLOCK_LEVEL,
      });
    }
  }, [ownXpProfile]);

  const dismissCelebration = useCallback(async () => {
    const celebration = activeCelebration;
    setActiveCelebration(null);
    if (!uid || !ownXpProfile || !celebration) return;
    if (ownXpProfile.lastCelebratedLevel >= celebration.newLevel) return;
    try {
      await updateDoc(doc(db, 'xpProfiles', uid), {
        lastCelebratedLevel: celebration.newLevel,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }
  }, [activeCelebration, uid, ownXpProfile]);

  // 5. Evaluate today's real Daily Challenge proofs from Firestore (viewing never completes)
  const refreshDailyChallenges = useCallback(async () => {
    const todayKey = getIstDateKey(getNow());
    const defs = getDailyChallengesForDate(todayKey);

    if (!uid) {
      setDailyChallenges(
        defs.map((d) => ({ ...d, completed: false, claimed: false, proofId: null }))
      );
      return;
    }

    setChallengesLoading(true);
    try {
      const publishProof =
        cloudEntries.find(
          (entry) =>
            entry.creatorUid === uid && getIstDateKey(new Date(entry.createdAt)) === todayKey
        )?.id ?? null;

      // Query user's own events and comments to verify share & discussion proofs
      const [eventsSnap, commentsSnap] = await Promise.all([
        getDocs(query(collection(db, 'xpEvents'), where('actorUid', '==', uid), limit(100))),
        getDocs(query(collection(db, 'comments'), where('authorUid', '==', uid), limit(100))),
      ]);

      const claimedChallengeIds = new Set<string>();
      let shareProofId: string | null = null;

      eventsSnap.forEach((snap) => {
        const d = snap.data();
        if (d.type === 'daily_challenge') {
          claimedChallengeIds.add(snap.id);
        }
        if (d.type === 'share_slang' && d.istDate === todayKey && !shareProofId) {
          shareProofId = snap.id;
        }
      });

      let commentProofId: string | null = null;
      commentsSnap.forEach((snap) => {
        const d = snap.data();
        const createdIso = toIso(d.createdAt);
        if (getIstDateKey(new Date(createdIso)) === todayKey && !commentProofId) {
          commentProofId = snap.id;
        }
      });

      const statuses: DailyChallengeStatus[] = defs.map((def) => {
        const expectedEventId = makeDailyChallengeEventId(def.type, todayKey, uid);
        const claimed = claimedChallengeIds.has(expectedEventId);
        let proofId: string | null = null;
        if (def.type === 'daily_publish') proofId = publishProof;
        if (def.type === 'daily_share') proofId = shareProofId;
        if (def.type === 'daily_discuss') proofId = commentProofId;

        return {
          ...def,
          completed: Boolean(proofId) || claimed,
          claimed,
          proofId,
        };
      });

      setDailyChallenges(statuses);
    } catch {
      setDailyChallenges(
        defs.map((d) => ({ ...d, completed: false, claimed: false, proofId: null }))
      );
    } finally {
      setChallengesLoading(false);
    }
  }, [uid, cloudEntries, getNow]);

  useEffect(() => {
    if (!authReady) return;
    void refreshDailyChallenges();
  }, [authReady, uid, cloudEntries.length, xpTransactions.length, refreshDailyChallenges]);

  const claimDailyChallenge = useCallback(
    async (type: DailyChallengeType): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser || !currentUser || !uid) {
        openAuthModal('Sign in with Google to claim daily challenge XP.');
        return { ok: false, error: 'Sign in required.' };
      }

      const target = dailyChallenges.find((c) => c.type === type);
      if (!target) {
        return { ok: false, error: 'Challenge not found.' };
      }
      if (target.claimed) {
        return { ok: false, error: 'You already claimed this daily challenge today.' };
      }
      if (!target.completed || !target.proofId) {
        return {
          ok: false,
          error: 'Complete the activity first — viewing a challenge does not unlock the reward.',
        };
      }

      try {
        const xpProf = await ensureXpProfileExists(
          uid,
          currentUser.username,
          currentUser.avatarUrl,
          getNow()
        );
        if (!xpProf) {
          return { ok: false, error: 'Could not load your XP profile.' };
        }

        const todayKey = getIstDateKey(getNow());
        const eventId = makeDailyChallengeEventId(type, todayKey, uid);
        const existingEvent = await getDoc(doc(db, 'xpEvents', eventId));
        if (existingEvent.exists()) {
          await refreshDailyChallenges();
          return { ok: false, error: 'Challenge reward already claimed.' };
        }

        const batch = writeBatch(db);
        stageXpAwardOnBatch(batch, {
          targetProfile: xpProf,
          actorUid: uid,
          eventId,
          type: 'daily_challenge',
          amount: XP_REWARDS.daily_challenge,
          referenceId: target.proofId,
          reason: `Completed daily challenge: ${target.title}`,
          notificationTitle: '+25 XP — Daily Challenge Complete',
          notificationMessage: `You earned +25 XP for completing "${target.title}"!`,
          notificationKind: 'xp',
          notificationLinkTo: '/profile',
          now: getNow(),
        });

        await batch.commit();
        await refreshDailyChallenges();
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Could not verify challenge completion right now. Try refreshing.',
        };
      }
    },
    [firebaseUser, currentUser, uid, dailyChallenges, openAuthModal, getNow, refreshDailyChallenges]
  );

  // 6. Share slang (+5 XP sharer once per slang; +10 XP original creator if another user shares)
  const recordSlangShare = useCallback(
    async (entry: SlangEntry): Promise<{ sharerAwarded: boolean; creatorAwarded: boolean }> => {
      if (!firebaseUser || !currentUser || !uid || !firebaseUser.emailVerified) {
        return { sharerAwarded: false, creatorAwarded: false };
      }

      let sharerAwarded = false;
      let creatorAwarded = false;
      const now = getNow();

      // Batch 1: Sharer +5 XP (one reward per user per slang) + atomic sharesCount increment
      try {
        const shareEventId = makeShareEventId(entry.id, uid);
        const [existingShare, liveSlangSnap] = await Promise.all([
          getDoc(doc(db, 'xpEvents', shareEventId)),
          entry.isCloud ? getDoc(doc(db, 'slang', entry.id)) : Promise.resolve(null),
        ]);
        if (!existingShare.exists()) {
          const sharerXp = await ensureXpProfileExists(
            uid,
            currentUser.username,
            currentUser.avatarUrl,
            now
          );
          if (sharerXp) {
            const batch = writeBatch(db);
            stageXpAwardOnBatch(batch, {
              targetProfile: sharerXp,
              actorUid: uid,
              eventId: shareEventId,
              type: 'share_slang',
              amount: XP_REWARDS.share_slang,
              referenceId: entry.id,
              reason: `Shared "${entry.term}"`,
              skipXpNotification: true, // Avoid noisy notification spam for minor +5 share actions
              now,
            });
            if (liveSlangSnap && liveSlangSnap.exists()) {
              const prevShares =
                typeof liveSlangSnap.data().sharesCount === 'number'
                  ? liveSlangSnap.data().sharesCount
                  : 0;
              batch.update(doc(db, 'slang', entry.id), {
                sharesCount: prevShares + 1,
                lastEngagementAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
            sharerAwarded = true;
          }
        }
      } catch {
        // Non-fatal: share link still worked
      }

      // Batch 2: Creator +10 XP (only for cloud slang shared by a different unique user)
      if (entry.isCloud && entry.creatorUid && entry.creatorUid !== uid) {
        try {
          const creatorEventId = makeCreatorShareEventId(entry.id, uid);
          const [existingCreatorEvent, creatorXpSnap] = await Promise.all([
            getDoc(doc(db, 'xpEvents', creatorEventId)),
            getDoc(doc(db, 'xpProfiles', entry.creatorUid)),
          ]);
          if (!existingCreatorEvent.exists() && creatorXpSnap.exists()) {
            const creatorXp = parseXpProfileDoc(
              creatorXpSnap.id,
              creatorXpSnap.data() as Record<string, unknown>
            );
            const batch = writeBatch(db);
            stageXpAwardOnBatch(batch, {
              targetProfile: creatorXp,
              actorUid: uid,
              eventId: creatorEventId,
              type: 'slang_shared',
              amount: XP_REWARDS.slang_shared,
              referenceId: entry.id,
              reason: `Your slang "${entry.term}" was shared`,
              notificationTitle: '+10 XP — Your Slang Was Shared',
              notificationMessage: `Someone shared your slang "${entry.term}". +10 XP`,
              notificationKind: 'xp',
              notificationLinkTo: `/slang/${entry.slug}`,
              now,
            });
            await batch.commit();
            creatorAwarded = true;
          }
        } catch {
          // Non-fatal
        }
      }

      return { sharerAwarded, creatorAwarded };
    },
    [firebaseUser, currentUser, uid, getNow]
  );

  // 7. Custom Role Title (Level 4+ ONLY — server-side validation + Firestore rule enforcement)
  const saveCustomRoleTitle = useCallback(
    async (rawTitle: string | null): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser || !uid || !ownXpProfile) {
        return { ok: false, error: 'Sign in with Google first.' };
      }
      if (ownXpProfile.level < CUSTOM_ROLE_UNLOCK_LEVEL || !ownXpProfile.customRoleUnlocked) {
        return {
          ok: false,
          error: 'Custom role titles unlock permanently at Level 4 (800 XP).',
        };
      }

      let sanitized = '';
      if (rawTitle !== null && rawTitle.trim() !== '') {
        const localCheck = validateCustomRoleTitle(rawTitle);
        if (!localCheck.valid) {
          return { ok: false, error: localCheck.error };
        }
        sanitized = localCheck.sanitized;
      }

      // Server-side validation call with verified Firebase ID token
      try {
        const idToken = await firebaseUser.getIdToken();
        const resp = await fetch('/api/roles/validate-title', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Firebase-Auth': idToken,
          },
          body: JSON.stringify({ title: sanitized, idToken }),
        });
        const data = (await resp.json()) as {
          valid?: boolean;
          sanitized?: string;
          error?: string;
        };
        if (!resp.ok || !data.valid) {
          return { ok: false, error: data.error ?? 'Custom role title validation failed.' };
        }
        sanitized = data.sanitized ?? '';
      } catch {
        return { ok: false, error: 'Could not validate role title right now. Please try again.' };
      }

      const nextActive = resolveActiveRoleTitle(ownXpProfile.level, sanitized || null);
      try {
        await updateDoc(doc(db, 'xpProfiles', uid), {
          customRoleTitle: sanitized,
          activeRoleTitle: nextActive,
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not save your custom role title.' };
      }
    },
    [firebaseUser, uid, ownXpProfile]
  );

  // 8. Follow / Unfollow + Lifetime Unique Follower Milestones (+20 XP at 10, 25, 50, 100, 250)
  const checkIsFollowing = useCallback(
    async (targetUid: string): Promise<boolean> => {
      if (!uid || !targetUid || targetUid === uid) return false;
      try {
        const snap = await getDoc(doc(db, 'profiles', targetUid, 'followers', uid));
        return snap.exists();
      } catch {
        return false;
      }
    },
    [uid]
  );

  const toggleFollowUser = useCallback(
    async (
      targetProfile: UserProfile
    ): Promise<{ ok: boolean; following: boolean; error?: string }> => {
      if (!firebaseUser || !currentUser || !uid) {
        openAuthModal('Sign in with Google to follow creators.');
        return { ok: false, following: false, error: 'Sign in required.' };
      }
      if (targetProfile.id === uid) {
        return { ok: false, following: false, error: 'You cannot follow yourself.' };
      }
      // Bundled editorial showcase accounts (usr_*) are not real cloud profiles
      if (targetProfile.id.startsWith('usr_')) {
        return {
          ok: false,
          following: false,
          error: 'Only registered community profiles can be followed.',
        };
      }

      const targetUid = targetProfile.id;
      const followerRef = doc(db, 'profiles', targetUid, 'followers', uid);
      const followingMirrorRef = doc(db, 'profiles', uid, 'following', targetUid);
      const uniqueFollowerRef = doc(db, 'profiles', targetUid, 'uniqueFollowers', uid);
      const targetXpRef = doc(db, 'xpProfiles', targetUid);

      try {
        const [followerSnap, uniqueSnap, targetXpSnap] = await Promise.all([
          getDoc(followerRef),
          getDoc(uniqueFollowerRef),
          getDoc(targetXpRef),
        ]);

        const alreadyFollowing = followerSnap.exists();
        const batch = writeBatch(db);

        if (alreadyFollowing) {
          batch.delete(followerRef);
          batch.delete(followingMirrorRef);
          if (targetXpSnap.exists()) {
            const parsed = parseXpProfileDoc(
              targetXpSnap.id,
              targetXpSnap.data() as Record<string, unknown>
            );
            batch.update(targetXpRef, {
              followersCount: Math.max(0, parsed.followersCount - 1),
              lifetimeUniqueFollowers: parsed.lifetimeUniqueFollowers,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          return { ok: true, following: false };
        }

        // Following!
        const isFirstUniqueFollow = !uniqueSnap.exists();
        batch.set(followerRef, {
          followerUid: uid,
          targetUid,
          createdAt: serverTimestamp(),
        });
        batch.set(followingMirrorRef, {
          followerUid: uid,
          targetUid,
          createdAt: serverTimestamp(),
        });
        if (isFirstUniqueFollow) {
          batch.set(uniqueFollowerRef, {
            followerUid: uid,
            targetUid,
            createdAt: serverTimestamp(),
          });
        }

        let nextLifetimeUnique = 0;
        let updatedTargetXp: XpProfile | null = null;

        if (targetXpSnap.exists()) {
          const parsed = parseXpProfileDoc(
            targetXpSnap.id,
            targetXpSnap.data() as Record<string, unknown>
          );
          nextLifetimeUnique = isFirstUniqueFollow
            ? parsed.lifetimeUniqueFollowers + 1
            : parsed.lifetimeUniqueFollowers;
          batch.update(targetXpRef, {
            followersCount: parsed.followersCount + 1,
            lifetimeUniqueFollowers: nextLifetimeUnique,
            updatedAt: serverTimestamp(),
          });
          updatedTargetXp = {
            ...parsed,
            followersCount: parsed.followersCount + 1,
            lifetimeUniqueFollowers: nextLifetimeUnique,
          };
        }

        await batch.commit();

        // Check follower milestone reward (+20 XP at 10, 25, 50, 100, 250 lifetime unique followers)
        if (isFirstUniqueFollow && updatedTargetXp) {
          try {
            const claimedSet = new Set<number>();
            for (const m of FOLLOWER_MILESTONES) {
              if (nextLifetimeUnique >= m) {
                const evSnap = await getDoc(
                  doc(db, 'xpEvents', makeFollowerMilestoneEventId(targetUid, m))
                );
                if (evSnap.exists()) {
                  claimedSet.add(m);
                }
              }
            }
            const nextMilestone = getNextEligibleFollowerMilestone(nextLifetimeUnique, claimedSet);
            if (nextMilestone !== null) {
              const milestoneEventId = makeFollowerMilestoneEventId(targetUid, nextMilestone);
              const rewardBatch = writeBatch(db);
              stageXpAwardOnBatch(rewardBatch, {
                targetProfile: updatedTargetXp,
                actorUid: uid,
                eventId: milestoneEventId,
                type: 'follower_milestone',
                amount: XP_REWARDS.follower_milestone,
                referenceId: String(nextMilestone),
                reason: `Reached ${nextMilestone} followers milestone`,
                notificationTitle: `+20 XP — ${nextMilestone} Followers!`,
                notificationMessage: `You reached ${nextMilestone} unique followers on Slangur! +20 XP`,
                notificationKind: 'milestone',
                notificationLinkTo: '/profile',
                now: getNow(),
              });
              await rewardBatch.commit();
            }
          } catch {
            // Non-fatal
          }
        }

        return { ok: true, following: true };
      } catch {
        return { ok: false, following: false, error: 'Could not update follow status right now.' };
      }
    },
    [firebaseUser, currentUser, uid, openAuthModal, getNow]
  );

  // 9. Notifications read state
  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'notifications', notificationId), { read: true });
      } catch {
        // Non-fatal
      }
    },
    [uid]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!uid) return;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      });
      await batch.commit();
    } catch {
      // Non-fatal
    }
  }, [uid, notifications]);

  // 10. Public Leaderboard Queries (Weekly IST, Monthly IST, All-Time; bounded <= 100, zero PII)
  const fetchLeaderboard = useCallback(
    async (
      period: LeaderboardPeriod
    ): Promise<{
      rows: LeaderboardRow[];
      currentUserRow: LeaderboardRow | null;
      outsideTop100: boolean;
    }> => {
      const now = getNow();
      let profiles: XpProfile[] = [];

      if (period === 'all-time') {
        const snap = await getDocs(
          query(collection(db, 'xpProfiles'), orderBy('xp', 'desc'), limit(100))
        );
        profiles = snap.docs.map((d) =>
          parseXpProfileDoc(d.id, d.data() as Record<string, unknown>)
        );
      } else if (period === 'weekly') {
        const currentWeek = getIstWeekKey(now);
        const snap = await getDocs(
          query(
            collection(db, 'xpProfiles'),
            where('weeklyPeriodKey', '==', currentWeek),
            limit(100)
          )
        );
        profiles = snap.docs.map((d) =>
          parseXpProfileDoc(d.id, d.data() as Record<string, unknown>)
        );
      } else {
        const currentMonth = getIstMonthKey(now);
        const snap = await getDocs(
          query(
            collection(db, 'xpProfiles'),
            where('monthlyPeriodKey', '==', currentMonth),
            limit(100)
          )
        );
        profiles = snap.docs.map((d) =>
          parseXpProfileDoc(d.id, d.data() as Record<string, unknown>)
        );
      }

      const scored = profiles
        .map((profile) => ({
          profile,
          score: getLeaderboardScoreForPeriod(profile, period, now),
        }))
        .filter((item) => (period === 'all-time' ? true : item.score > 0))
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return b.profile.xp - a.profile.xp;
        });

      const rows: LeaderboardRow[] = scored.map((item, index) => ({
        rank: index + 1,
        profile: item.profile,
        score: item.score,
      }));

      if (!ownXpProfile) {
        return { rows, currentUserRow: null, outsideTop100: false };
      }

      const ownFound = rows.find((r) => r.profile.uid === ownXpProfile.uid) ?? null;
      if (ownFound) {
        return { rows, currentUserRow: ownFound, outsideTop100: false };
      }

      const ownScore = getLeaderboardScoreForPeriod(ownXpProfile, period, now);
      return {
        rows,
        currentUserRow: {
          rank: rows.length + 1,
          profile: ownXpProfile,
          score: ownScore,
        },
        outsideTop100: rows.length >= 100,
      };
    },
    [getNow, ownXpProfile]
  );

  // Lookup maps for rendering Role Badges beside usernames across Slangur
  const xpProfilesByUid = useMemo(() => {
    const map: Record<string, XpProfile> = {};
    publicXpProfiles.forEach((p) => {
      map[p.uid] = p;
    });
    if (ownXpProfile) {
      map[ownXpProfile.uid] = ownXpProfile;
    }
    return map;
  }, [publicXpProfiles, ownXpProfile]);

  const xpProfilesByUsernameLower = useMemo(() => {
    const map: Record<string, XpProfile> = {};
    Object.values(xpProfilesByUid).forEach((p) => {
      map[p.username.toLowerCase()] = p;
    });
    return map;
  }, [xpProfilesByUid]);

  const getXpProfileByUid = useCallback(
    (targetUid: string | undefined) => (targetUid ? xpProfilesByUid[targetUid] ?? null : null),
    [xpProfilesByUid]
  );

  const getXpProfileByUsername = useCallback(
    (username: string | undefined) =>
      username ? xpProfilesByUsernameLower[username.replace(/^@/, '').toLowerCase()] ?? null : null,
    [xpProfilesByUsernameLower]
  );

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo<XpContextValue>(
    () => ({
      ownXpProfile,
      xpProfilesByUid,
      xpTransactions,
      notifications,
      unreadNotificationsCount,
      dailyChallenges,
      challengesLoading,
      activeCelebration,
      istDateKey,
      istWeekKey,
      istMonthKey,
      getXpProfileByUid,
      getXpProfileByUsername,
      dismissCelebration,
      recordSlangShare,
      claimDailyChallenge,
      refreshDailyChallenges,
      saveCustomRoleTitle,
      checkIsFollowing,
      toggleFollowUser,
      markNotificationRead,
      markAllNotificationsRead,
      fetchLeaderboard,
    }),
    [
      ownXpProfile,
      xpProfilesByUid,
      xpTransactions,
      notifications,
      unreadNotificationsCount,
      dailyChallenges,
      challengesLoading,
      activeCelebration,
      istDateKey,
      istWeekKey,
      istMonthKey,
      getXpProfileByUid,
      getXpProfileByUsername,
      dismissCelebration,
      recordSlangShare,
      claimDailyChallenge,
      refreshDailyChallenges,
      saveCustomRoleTitle,
      checkIsFollowing,
      toggleFollowUser,
      markNotificationRead,
      markAllNotificationsRead,
      fetchLeaderboard,
    ]
  );

  return <XpContext.Provider value={value}>{children}</XpContext.Provider>;
}

export function useXp(): XpContextValue {
  const ctx = useContext(XpContext);
  if (!ctx) {
    throw new Error('useXp must be used inside XpProvider');
  }
  return ctx;
}
