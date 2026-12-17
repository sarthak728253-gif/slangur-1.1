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
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { computeFollowTransition, computeReconciledCounts } from '../lib/followLogic';
import {
  CUSTOM_ROLE_UNLOCK_LEVEL,
  evaluateLevelUpCelebration,
  getCrossedFollowerMilestone,
  getDailyChallengesForDate,
  getEligibleFollowerMilestones,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  getLeaderboardScoreForPeriod,
  isSelfClaimRelevantEventId,
  makeCreatorShareEventId,
  makeDailyChallengeEventId,
  makeDailyLoginEventId,
  makeFollowerMilestoneEventId,
  makeShareEventId,
  persistClaimedEventIdsWithQuotaFallback,
  resolveActiveRoleTitle,
  SelfClaimScanDiagnostics,
  validateCustomRoleTitle,
  XP_REWARDS,
} from '../lib/xpLogic';
import { getSyncedNow, syncServerTime } from '../lib/serverTime';
import {
  buildLegacyFollowedXpProfilePayload,
  ensureXpProfileExists,
  fetchFreshXpProfile,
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
  topCreators: XpProfile[];
  xpProfilesByUid: Record<string, XpProfile>;
  xpTransactions: XpTransaction[];
  notifications: UserNotification[];
  unreadNotificationsCount: number;
  dailyChallenges: DailyChallengeStatus[];
  challengesLoading: boolean;
  activeCelebration: LevelUpCelebration | null;
  selfClaimDiagnostics: SelfClaimScanDiagnostics | null;
  istDateKey: string;
  istWeekKey: string;
  istMonthKey: string;
  getXpProfileByUid: (uid: string | undefined) => XpProfile | null;
  getXpProfileByUsername: (username: string | undefined) => XpProfile | null;
  loadTopCreators: (maxCount?: number) => Promise<void>;
  ensureXpProfilesLoaded: (uids: string[]) => Promise<void>;
  watchXpProfile: (targetUid: string) => () => void;
  dismissCelebration: () => Promise<void>;
  recordSlangShare: (entry: SlangEntry) => Promise<{
    sharerAwarded: boolean;
    creatorAwarded: boolean;
  }>;
  claimDailyChallenge: (type: DailyChallengeType) => Promise<{ ok: boolean; error?: string }>;
  refreshDailyChallenges: () => Promise<void>;
  saveCustomRoleTitle: (rawTitle: string | null) => Promise<{ ok: boolean; error?: string }>;
  checkIsFollowing: (targetUid: string) => Promise<boolean>;
  toggleFollowUser: (
    targetProfile: UserProfile,
    desiredFollowing?: boolean
  ) => Promise<{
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

const CLAIMED_XP_EVENTS_STORAGE_PREFIX = 'slangur_xp_claimed_events_v1_';

function readLocalClaimedEventIds(uid: string): Set<string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(`${CLAIMED_XP_EVENTS_STORAGE_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter(
        (item): item is string =>
          typeof item === 'string' && item.length > 0 && isSelfClaimRelevantEventId(item)
      )
    );
  } catch {
    return new Set();
  }
}

function writeLocalClaimedEventIds(uid: string, ids: ReadonlySet<string>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    persistClaimedEventIdsWithQuotaFallback(
      window.localStorage,
      `${CLAIMED_XP_EVENTS_STORAGE_PREFIX}${uid}`,
      ids
    );
  } catch {
    // Non-fatal: storage quota or private browsing
  }
}

export function XpProvider({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, currentUser, cloudEntries, patchCachedCloudEntry, openAuthModal } =
    useSlang();

  const [ownXpProfile, setOwnXpProfile] = useState<XpProfile | null>(null);
  const [ownXpProfileLoaded, setOwnXpProfileLoaded] = useState(false);
  const [topCreators, setTopCreators] = useState<XpProfile[]>([]);
  const [cachedXpProfiles, setCachedXpProfiles] = useState<Record<string, XpProfile>>({});
  const [watchedXpProfiles, setWatchedXpProfiles] = useState<Record<string, XpProfile>>({});
  const [xpTransactions, setXpTransactions] = useState<XpTransaction[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [dailyChallenges, setDailyChallenges] = useState<DailyChallengeStatus[]>([]);
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [activeCelebration, setActiveCelebration] = useState<LevelUpCelebration | null>(null);
  const selfClaimDiagnostics: SelfClaimScanDiagnostics | null = null;

  const [timeSynced, setTimeSynced] = useState(false);

  const initInFlightRef = useRef<string | null>(null);
  const loginClaimAttemptedRef = useRef<string | null>(null);
  const reconcileAttemptedRef = useRef<string | null>(null);
  const knownClaimedIdsRef = useRef<Set<string>>(new Set());
  const followerRecoveryInFlightRef = useRef<boolean>(false);
  const followInFlightRef = useRef<Set<string>>(new Set());
  const watchEntriesRef = useRef<Map<string, { count: number; unsub: () => void }>>(new Map());
  const topCreatorsLoadedRef = useRef(false);
  const topCreatorsPromiseRef = useRef<Promise<void> | null>(null);
  const attemptedXpUidsRef = useRef<Set<string>>(new Set());
  const inFlightXpUidsRef = useRef<Set<string>>(new Set());

  const cloudEntriesRef = useRef(cloudEntries);
  cloudEntriesRef.current = cloudEntries;
  const ownXpProfileRef = useRef(ownXpProfile);
  ownXpProfileRef.current = ownXpProfile;
  const cachedXpProfilesRef = useRef(cachedXpProfiles);
  cachedXpProfilesRef.current = cachedXpProfiles;
  const watchedXpProfilesRef = useRef(watchedXpProfiles);
  watchedXpProfilesRef.current = watchedXpProfiles;
  const topCreatorsRef = useRef(topCreators);
  topCreatorsRef.current = topCreators;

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

  // Bounded one-time top creators loader for desktop right rail (reads max 5 docs instead of 100 live)
  const loadTopCreators = useCallback(async (maxCount = 5) => {
    const safeLimit = Math.max(1, Math.min(20, maxCount));
    if (topCreatorsLoadedRef.current) return;
    if (topCreatorsPromiseRef.current) {
      await topCreatorsPromiseRef.current;
      return;
    }

    const promise = (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'xpProfiles'), orderBy('xp', 'desc'), limit(safeLimit))
        );
        const list = snap.docs.map((d) =>
          parseXpProfileDoc(d.id, d.data() as Record<string, unknown>)
        );
        topCreatorsLoadedRef.current = true;
        setTopCreators(list);
        if (list.length > 0) {
          setCachedXpProfiles((prev) => {
            const next = { ...prev };
            list.forEach((p) => {
              next[p.uid] = p;
              attemptedXpUidsRef.current.add(p.uid);
            });
            return next;
          });
        }
      } catch {
        // Non-fatal: rail gracefully stays hidden or uses already-cached creators
      } finally {
        topCreatorsPromiseRef.current = null;
      }
    })();

    topCreatorsPromiseRef.current = promise;
    await promise;
  }, []);

  // On-demand batched XP profile loader for visible cards/comments (avoids global 100-doc listener)
  const ensureXpProfilesLoaded = useCallback(async (uids: string[]) => {
    const pending: string[] = [];
    const seen = new Set<string>();
    const ownUid = ownXpProfileRef.current?.uid;

    for (const rawUid of uids) {
      const targetUid = rawUid?.trim();
      if (!targetUid || targetUid.startsWith('usr_') || seen.has(targetUid)) continue;
      seen.add(targetUid);
      if (ownUid && targetUid === ownUid) continue;
      if (cachedXpProfilesRef.current[targetUid] || watchedXpProfilesRef.current[targetUid]) {
        continue;
      }
      if (topCreatorsRef.current.some((p) => p.uid === targetUid)) continue;
      if (attemptedXpUidsRef.current.has(targetUid) || inFlightXpUidsRef.current.has(targetUid)) {
        continue;
      }
      pending.push(targetUid);
    }

    if (pending.length === 0) return;

    pending.forEach((id) => inFlightXpUidsRef.current.add(id));
    const fetched: Record<string, XpProfile> = {};

    try {
      for (let i = 0; i < pending.length; i += 10) {
        const chunk = pending.slice(i, i + 10);
        chunk.forEach((id) => attemptedXpUidsRef.current.add(id));
        await Promise.all(
          chunk.map(async (singleUid) => {
            try {
              const snap = await getDoc(doc(db, 'xpProfiles', singleUid));
              if (snap.exists()) {
                fetched[snap.id] = parseXpProfileDoc(
                  snap.id,
                  snap.data() as Record<string, unknown>
                );
              }
            } catch {
              // Ignore single missing/denied profile
            }
          })
        );
      }

      if (Object.keys(fetched).length > 0) {
        setCachedXpProfiles((prev) => ({ ...prev, ...fetched }));
      }
    } finally {
      pending.forEach((id) => inFlightXpUidsRef.current.delete(id));
    }
  }, []);

  const uid = firebaseUser?.uid ?? null;

  // 2. Subscribe to own XP profile, XP history transactions, and in-app notifications
  useEffect(() => {
    if (!authReady || !uid) {
      setOwnXpProfile(null);
      setOwnXpProfileLoaded(false);
      setXpTransactions([]);
      setNotifications([]);
      setDailyChallenges([]);
      setActiveCelebration(null);
      initInFlightRef.current = null;
      loginClaimAttemptedRef.current = null;
      reconcileAttemptedRef.current = null;
      knownClaimedIdsRef.current = new Set();
      followerRecoveryInFlightRef.current = false;
      return;
    }

    setOwnXpProfileLoaded(false);

    const unsubOwnXp = onSnapshot(
      doc(db, 'xpProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setOwnXpProfile(parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>));
        } else {
          setOwnXpProfile(null);
        }
        setOwnXpProfileLoaded(true);
      },
      () => {
        setOwnXpProfileLoaded(true);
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

  // 3. Auto-initialize XP profile + claim once-per-IST-day login (+5 XP)
  useEffect(() => {
    if (
      !authReady ||
      !timeSynced ||
      !uid ||
      !currentUser ||
      !firebaseUser?.emailVerified ||
      !ownXpProfileLoaded
    ) {
      return;
    }

    const todayKey = getIstDateKey(getNow());
    const claimGuardKey = `${uid}_${todayKey}`;
    if (loginClaimAttemptedRef.current === claimGuardKey) return;
    if (initInFlightRef.current === claimGuardKey) return;

    if (ownXpProfile?.lastLoginRewardDate === todayKey) {
      loginClaimAttemptedRef.current = claimGuardKey;
      return;
    }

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

        const commitLoginBatch = async (profileSnapshot: XpProfile) => {
          const batch = writeBatch(db);
          stageXpAwardOnBatch(batch, {
            targetProfile: profileSnapshot,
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
        };

        try {
          await commitLoginBatch(xpProf);
        } catch (firstErr) {
          const freshXp = await fetchFreshXpProfile(uid);
          if (freshXp && freshXp.xp !== xpProf.xp) {
            await commitLoginBatch(freshXp);
          } else {
            throw firstErr;
          }
        }

        loginClaimAttemptedRef.current = claimGuardKey;
      } catch (err) {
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
  }, [
    authReady,
    timeSynced,
    ownXpProfileLoaded,
    uid,
    currentUser?.username,
    currentUser?.avatarUrl,
    firebaseUser?.emailVerified,
    ownXpProfile?.lastLoginRewardDate,
    getNow,
  ]);

  // 3b. Safe one-time reconciliation of legacy follower/following counts against actual subcollections
  const isCountsReconciled = Boolean(ownXpProfile?.countsReconciled);

  useEffect(() => {
    if (
      !authReady ||
      !ownXpProfileLoaded ||
      !uid ||
      !firebaseUser?.emailVerified ||
      !ownXpProfile ||
      isCountsReconciled
    ) {
      return;
    }
    if (reconcileAttemptedRef.current === uid) return;
    reconcileAttemptedRef.current = uid;

    let cancelled = false;

    const reconcile = async () => {
      try {
        const [followersSnap, followingSnap] = await Promise.all([
          getDocs(query(collection(db, 'profiles', uid, 'followers'), limit(100))),
          getDocs(query(collection(db, 'profiles', uid, 'following'), limit(100))),
        ]);
        if (cancelled) return;

        const actualFollowerUids = followersSnap.docs.map((d) => d.id);
        const actualFollowingUids = followingSnap.docs.map((d) => d.id);
        const xpRef = doc(db, 'xpProfiles', uid);

        await runTransaction(db, async (tx) => {
          const snap = await tx.get(xpRef);
          if (!snap.exists()) return;
          const raw = snap.data() as Record<string, unknown>;
          if (raw.countsReconciled === true) return;

          const parsed = parseXpProfileDoc(snap.id, raw);
          const rec = computeReconciledCounts({
            storedFollowersCount: parsed.followersCount,
            storedLifetimeUniqueFollowers: parsed.lifetimeUniqueFollowers,
            storedFollowingCount: parsed.followingCount,
            hasFollowingCountField: typeof raw.followingCount === 'number',
            hasReconciledFlag: false,
            actualFollowerUids,
            actualFollowingUids,
          });

          if (!rec.needsReconcile) return;

          tx.update(xpRef, {
            followersCount: rec.followersCount,
            lifetimeUniqueFollowers: rec.lifetimeUniqueFollowers,
            followingCount: rec.followingCount,
            lastFollowTargetUid: rec.witnessUid,
            countsReconciled: true,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (err) {
        console.warn('Follower/following count reconciliation skipped:', err);
      }
    };

    void reconcile();

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    ownXpProfileLoaded,
    uid,
    firebaseUser?.emailVerified,
    ownXpProfile?.uid,
    isCountsReconciled,
  ]);

  // 3d. Lightweight owner recovery if lifetimeUniqueFollowers crosses a milestone mid-session
  const ownLifetimeFollowers = ownXpProfile?.lifetimeUniqueFollowers ?? 0;
  useEffect(() => {
    if (
      !authReady ||
      !timeSynced ||
      !ownXpProfileLoaded ||
      !uid ||
      !firebaseUser?.emailVerified ||
      ownLifetimeFollowers < 10
    ) {
      return;
    }

    const known = new Set<string>([
      ...knownClaimedIdsRef.current,
      ...xpTransactions.map((t) => t.eventId),
    ]);
    const localIds = readLocalClaimedEventIds(uid);
    localIds.forEach((id) => known.add(id));

    const eligible = getEligibleFollowerMilestones(ownLifetimeFollowers, known, uid);
    if (eligible.length === 0 || followerRecoveryInFlightRef.current) return;

    let cancelled = false;
    followerRecoveryInFlightRef.current = true;

    const timer = setTimeout(async () => {
      try {
        for (const milestone of eligible) {
          if (cancelled) break;
          const eventId = makeFollowerMilestoneEventId(uid, milestone);
          try {
            const existingSnap = await getDoc(doc(db, 'xpEvents', eventId));
            if (existingSnap.exists()) {
              knownClaimedIdsRef.current.add(eventId);
              localIds.add(eventId);
              writeLocalClaimedEventIds(uid, localIds);
              continue;
            }
          } catch {
            // Continue cautiously
          }

          for (let attempt = 0; attempt < 2; attempt += 1) {
            const freshOwn = await fetchFreshXpProfile(uid);
            if (cancelled || !freshOwn || freshOwn.lifetimeUniqueFollowers < milestone) break;
            try {
              const batch = writeBatch(db);
              stageXpAwardOnBatch(batch, {
                targetProfile: freshOwn,
                actorUid: uid,
                eventId,
                type: 'follower_milestone',
                amount: XP_REWARDS.follower_milestone,
                referenceId: String(milestone),
                reason: `Reached ${milestone} followers milestone`,
                notificationTitle: `+20 XP — ${milestone} Followers!`,
                notificationMessage: `You reached ${milestone} unique followers on Slangur! +20 XP`,
                notificationKind: 'milestone',
                notificationLinkTo: '/profile',
                now: getNow(),
              });
              await batch.commit();
              knownClaimedIdsRef.current.add(eventId);
              localIds.add(eventId);
              writeLocalClaimedEventIds(uid, localIds);
              break;
            } catch {
              const checkAfter = await fetchFreshXpProfile(uid);
              if (!checkAfter || checkAfter.xp === freshOwn.xp) {
                break;
              }
            }
          }
        }
      } catch {
        // Non-fatal
      } finally {
        followerRecoveryInFlightRef.current = false;
      }
    }, 1200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      followerRecoveryInFlightRef.current = false;
    };
  }, [
    authReady,
    timeSynced,
    ownXpProfileLoaded,
    uid,
    firebaseUser?.emailVerified,
    ownLifetimeFollowers,
    xpTransactions,
    getNow,
  ]);

  // 4. Detect level-up transitions and trigger celebration modal once per level
  const ownLevel = ownXpProfile?.level ?? 0;
  const ownXpValue = ownXpProfile?.xp ?? 0;
  const ownLastCelebratedLevel = ownXpProfile?.lastCelebratedLevel ?? 1;
  useEffect(() => {
    const nextCelebration = evaluateLevelUpCelebration({
      xpStateLoaded: ownXpProfileLoaded,
      xpProfile: ownXpProfile ? { level: ownLevel, xp: ownXpValue } : null,
      lastCelebratedLevel: ownLastCelebratedLevel,
    });
    if (nextCelebration) {
      setActiveCelebration(nextCelebration);
    }
  }, [ownXpProfileLoaded, ownXpProfile, ownLevel, ownXpValue, ownLastCelebratedLevel]);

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
      let publishProof =
        cloudEntriesRef.current.find(
          (entry) =>
            entry.creatorUid === uid && getIstDateKey(new Date(entry.createdAt)) === todayKey
        )?.id ?? null;

      // Query user's own events and comments to verify publish, share & discussion proofs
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
        if (d.type === 'publish_slang' && d.istDate === todayKey && !publishProof) {
          publishProof = typeof d.referenceId === 'string' && d.referenceId ? d.referenceId : snap.id;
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
  }, [uid, getNow]);

  useEffect(() => {
    if (!authReady) return;
    void refreshDailyChallenges();
  }, [authReady, uid, xpTransactions.length, refreshDailyChallenges]);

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
          getNow(),
          currentUser.isPublic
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

        const commitChallengeBatch = async (profileSnapshot: XpProfile) => {
          const batch = writeBatch(db);
          stageXpAwardOnBatch(batch, {
            targetProfile: profileSnapshot,
            actorUid: uid,
            eventId,
            type: 'daily_challenge',
            amount: XP_REWARDS.daily_challenge,
            referenceId: target.proofId!,
            reason: `Completed daily challenge: ${target.title}`,
            notificationTitle: '+25 XP — Daily Challenge Complete',
            notificationMessage: `You earned +25 XP for completing "${target.title}"!`,
            notificationKind: 'xp',
            notificationLinkTo: '/profile',
            now: getNow(),
          });
          await batch.commit();
        };

        try {
          await commitChallengeBatch(xpProf);
        } catch (firstErr) {
          const freshXp = await fetchFreshXpProfile(uid);
          if (freshXp && freshXp.xp !== xpProf.xp) {
            await commitChallengeBatch(freshXp);
          } else {
            throw firstErr;
          }
        }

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
      const isThirdPartyCloudShare = Boolean(
        entry.isCloud && entry.creatorUid && entry.creatorUid !== uid
      );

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
            const commitShareBatch = async (
              profileSnapshot: XpProfile,
              slangData: Record<string, unknown> | null
            ): Promise<number | null> => {
              const batch = writeBatch(db);
              stageXpAwardOnBatch(batch, {
                targetProfile: profileSnapshot,
                actorUid: uid,
                eventId: shareEventId,
                type: 'share_slang',
                amount: XP_REWARDS.share_slang,
                referenceId: entry.id,
                reason: `Shared "${entry.term}"`,
                skipXpNotification: true, // Avoid noisy notification spam for minor +5 share actions
                now,
              });
              let nextSharesCount: number | null = null;
              if (slangData) {
                const prevShares =
                  typeof slangData.sharesCount === 'number' ? slangData.sharesCount : 0;
                nextSharesCount = prevShares + 1;
                batch.update(doc(db, 'slang', entry.id), {
                  sharesCount: nextSharesCount,
                  lastEngagementAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              await batch.commit();
              return nextSharesCount;
            };

            let nextSharesCount: number | null = null;
            const initialSlangData =
              liveSlangSnap && liveSlangSnap.exists()
                ? (liveSlangSnap.data() as Record<string, unknown>)
                : null;

            try {
              nextSharesCount = await commitShareBatch(sharerXp, initialSlangData);
            } catch (firstErr) {
              const [freshXp, freshSlangSnap] = await Promise.all([
                fetchFreshXpProfile(uid),
                entry.isCloud ? getDoc(doc(db, 'slang', entry.id)) : Promise.resolve(null),
              ]);
              if (freshXp && freshXp.xp !== sharerXp.xp) {
                const freshSlangData =
                  freshSlangSnap && freshSlangSnap.exists()
                    ? (freshSlangSnap.data() as Record<string, unknown>)
                    : null;
                nextSharesCount = await commitShareBatch(freshXp, freshSlangData);
              } else {
                throw firstErr;
              }
            }

            if (nextSharesCount !== null) {
              const finalShares = nextSharesCount;
              patchCachedCloudEntry(entry.id, (prev) => ({
                ...prev,
                sharesCount: finalShares,
                lastEngagementAt: now.toISOString(),
              }));
            }
            sharerAwarded = true;
          }
        }
      } catch {
        // Non-fatal: share link still worked
      }

      // Batch 2: Creator +10 XP (only for cloud slang shared by a different unique user; if denied for private creator, owner self-claims via uniqueSharers)
      if (isThirdPartyCloudShare && entry.creatorUid) {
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
    [firebaseUser, currentUser, uid, getNow, patchCachedCloudEntry]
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

  // 8. Live XP Profile subscription for any viewed user (works beyond top-100 leaderboard cache)
  const watchXpProfile = useCallback((targetUid: string) => {
    if (!targetUid || targetUid.startsWith('usr_')) {
      return () => {};
    }

    const existing = watchEntriesRef.current.get(targetUid);
    if (existing) {
      existing.count += 1;
    } else {
      const unsub = onSnapshot(
        doc(db, 'xpProfiles', targetUid),
        (snap) => {
          if (snap.exists()) {
            const parsed = parseXpProfileDoc(snap.id, snap.data() as Record<string, unknown>);
            setWatchedXpProfiles((prev) => ({ ...prev, [targetUid]: parsed }));
          } else {
            setWatchedXpProfiles((prev) => {
              if (!(targetUid in prev)) return prev;
              const next = { ...prev };
              delete next[targetUid];
              return next;
            });
          }
        },
        () => {
          // Ignore transient offline listener issues
        }
      );
      watchEntriesRef.current.set(targetUid, { count: 1, unsub });
    }

    return () => {
      const entry = watchEntriesRef.current.get(targetUid);
      if (!entry) return;
      entry.count -= 1;
      if (entry.count <= 0) {
        entry.unsub();
        watchEntriesRef.current.delete(targetUid);
      }
    };
  }, []);

  useEffect(() => {
    const entriesMap = watchEntriesRef.current;
    return () => {
      entriesMap.forEach((entry) => entry.unsub());
      entriesMap.clear();
    };
  }, []);

  // 8b. Atomic Follow / Unfollow + Synchronized Followers/Following Counts + Milestones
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
      targetProfile: UserProfile,
      desiredFollowing?: boolean
    ): Promise<{ ok: boolean; following: boolean; error?: string }> => {
      if (!firebaseUser || !currentUser || !uid) {
        openAuthModal('Sign in with Google to follow creators.');
        return { ok: false, following: false, error: 'Sign in required.' };
      }
      if (!firebaseUser.emailVerified) {
        return {
          ok: false,
          following: false,
          error: 'Please verify your Google account email to follow creators.',
        };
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

      // Prevent overlapping duplicate clicks against the same target account
      if (followInFlightRef.current.has(targetUid)) {
        return {
          ok: false,
          following: Boolean(desiredFollowing),
          error: 'Follow update already in progress.',
        };
      }
      followInFlightRef.current.add(targetUid);

      const followerRef = doc(db, 'profiles', targetUid, 'followers', uid);
      const followingMirrorRef = doc(db, 'profiles', uid, 'following', targetUid);
      const uniqueFollowerRef = doc(db, 'profiles', targetUid, 'uniqueFollowers', uid);
      const targetXpRef = doc(db, 'xpProfiles', targetUid);
      const targetProfileRef = doc(db, 'profiles', targetUid);
      const actorXpRef = doc(db, 'xpProfiles', uid);

      try {
        const now = getNow();

        // Ensure the acting user has xpProfiles/{uid} so followingCount updates atomically
        const ensuredActor = await ensureXpProfileExists(
          uid,
          currentUser.username,
          currentUser.avatarUrl,
          now
        );
        if (!ensuredActor) {
          return {
            ok: false,
            following: false,
            error: 'Could not initialize your profile stats. Please try again.',
          };
        }

        const txResult = await runTransaction(db, async (tx) => {
          const [
            followerSnap,
            followingMirrorSnap,
            uniqueSnap,
            targetXpSnap,
            actorXpSnap,
          ] = await Promise.all([
            tx.get(followerRef),
            tx.get(followingMirrorRef),
            tx.get(uniqueFollowerRef),
            tx.get(targetXpRef),
            tx.get(actorXpRef),
          ]);

          const targetProfileSnap = !targetXpSnap.exists()
            ? await tx.get(targetProfileRef)
            : null;

          const parsedTargetXp = targetXpSnap.exists()
            ? parseXpProfileDoc(targetXpSnap.id, targetXpSnap.data() as Record<string, unknown>)
            : null;
          const parsedActorXp = actorXpSnap.exists()
            ? parseXpProfileDoc(actorXpSnap.id, actorXpSnap.data() as Record<string, unknown>)
            : ensuredActor;

          const plan = computeFollowTransition({
            actorUid: uid,
            targetUid,
            desiredFollowing,
            actor: {
              followingCount: parsedActorXp.followingCount,
              hasFollowingDoc: followingMirrorSnap.exists(),
            },
            target: {
              followersCount: parsedTargetXp?.followersCount ?? 0,
              lifetimeUniqueFollowers: parsedTargetXp?.lifetimeUniqueFollowers ?? 0,
              hasFollowerDoc: followerSnap.exists(),
              hasUniqueFollowerDoc: uniqueSnap.exists(),
            },
          });

          if (!plan.ok || !plan.changed) {
            return {
              ok: plan.ok,
              error: plan.error,
              following: plan.following,
              isFirstUniqueFollow: false,
              prevLifetimeUnique: parsedTargetXp?.lifetimeUniqueFollowers ?? 0,
              nextLifetimeUnique: parsedTargetXp?.lifetimeUniqueFollowers ?? 0,
              updatedTargetXp: parsedTargetXp,
              updatedActorXp: parsedActorXp,
            };
          }

          let nextTargetXpSnapshot: XpProfile | null = parsedTargetXp;

          if (plan.following) {
            if (plan.writeFollowerDoc) {
              tx.set(followerRef, {
                followerUid: uid,
                targetUid,
                createdAt: serverTimestamp(),
              });
            }
            if (plan.writeFollowingDoc) {
              tx.set(followingMirrorRef, {
                followerUid: uid,
                targetUid,
                createdAt: serverTimestamp(),
              });
            }
            if (plan.writeUniqueFollowerDoc) {
              tx.set(uniqueFollowerRef, {
                followerUid: uid,
                targetUid,
                createdAt: serverTimestamp(),
              });
            }

            if (plan.updateTargetXp) {
              if (parsedTargetXp) {
                tx.update(targetXpRef, {
                  followersCount: plan.nextTargetFollowersCount,
                  lifetimeUniqueFollowers: plan.nextTargetLifetimeUniqueFollowers,
                  updatedAt: serverTimestamp(),
                });
                nextTargetXpSnapshot = {
                  ...parsedTargetXp,
                  followersCount: plan.nextTargetFollowersCount,
                  lifetimeUniqueFollowers: plan.nextTargetLifetimeUniqueFollowers,
                };
              } else if (targetProfileSnap && targetProfileSnap.exists()) {
                const profData = targetProfileSnap.data() as Record<string, unknown>;
                const targetUsername =
                  typeof profData.username === 'string' && profData.username
                    ? profData.username
                    : targetProfile.username;
                const targetAvatar =
                  typeof profData.avatarUrl === 'string' ? profData.avatarUrl : '';
                const bootstrapPayload = buildLegacyFollowedXpProfilePayload(
                  targetUid,
                  targetUsername,
                  targetAvatar,
                  now
                );
                tx.set(targetXpRef, bootstrapPayload);
                nextTargetXpSnapshot = parseXpProfileDoc(
                  targetUid,
                  bootstrapPayload as unknown as Record<string, unknown>
                );
              } else {
                throw new Error('Target profile could not be found.');
              }
            }

            if (plan.updateActorXp && actorXpSnap.exists()) {
              tx.update(actorXpRef, {
                followingCount: plan.nextActorFollowingCount,
                lastFollowTargetUid: targetUid,
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            if (plan.deleteFollowerDoc) {
              tx.delete(followerRef);
            }
            if (plan.deleteFollowingDoc) {
              tx.delete(followingMirrorRef);
            }
            if (plan.updateTargetXp && parsedTargetXp) {
              tx.update(targetXpRef, {
                followersCount: plan.nextTargetFollowersCount,
                lifetimeUniqueFollowers: plan.nextTargetLifetimeUniqueFollowers,
                updatedAt: serverTimestamp(),
              });
              nextTargetXpSnapshot = {
                ...parsedTargetXp,
                followersCount: plan.nextTargetFollowersCount,
                lifetimeUniqueFollowers: plan.nextTargetLifetimeUniqueFollowers,
              };
            }
            if (plan.updateActorXp && actorXpSnap.exists()) {
              tx.update(actorXpRef, {
                followingCount: plan.nextActorFollowingCount,
                lastFollowTargetUid: targetUid,
                updatedAt: serverTimestamp(),
              });
            }
          }

          const nextActorXpSnapshot: XpProfile = {
            ...parsedActorXp,
            followingCount: plan.nextActorFollowingCount,
          };

          return {
            ok: true,
            following: plan.following,
            isFirstUniqueFollow: plan.following && plan.writeUniqueFollowerDoc,
            prevLifetimeUnique: parsedTargetXp?.lifetimeUniqueFollowers ?? 0,
            nextLifetimeUnique: plan.nextTargetLifetimeUniqueFollowers,
            updatedTargetXp: nextTargetXpSnapshot,
            updatedActorXp: nextActorXpSnapshot,
          };
        });

        if (!txResult.ok) {
          return {
            ok: false,
            following: txResult.following,
            error: txResult.error ?? 'Could not update follow status right now.',
          };
        }

        // Immediately sync local caches for instant UI feedback before snapshots round-trip
        if (txResult.updatedTargetXp) {
          const syncedTarget = txResult.updatedTargetXp;
          setWatchedXpProfiles((prev) => ({ ...prev, [targetUid]: syncedTarget }));
          setCachedXpProfiles((prev) => ({ ...prev, [targetUid]: syncedTarget }));
          setTopCreators((prev) =>
            prev.some((p) => p.uid === targetUid)
              ? prev.map((p) => (p.uid === targetUid ? syncedTarget : p))
              : prev
          );
        }
        if (txResult.updatedActorXp) {
          const syncedActor = txResult.updatedActorXp;
          setOwnXpProfile((prev) => (prev && prev.uid === uid ? syncedActor : prev));
        }

        // Check follower milestone reward (+20 XP at 10, 25, 50, 100, 250 lifetime unique followers)
        // Retries safely against live xpProfiles on concurrent XP contention; owner recovery (3d) also protects edge cases.
        if (txResult.isFirstUniqueFollow && txResult.updatedTargetXp) {
          const nextMilestone = getCrossedFollowerMilestone(
            txResult.prevLifetimeUnique,
            txResult.nextLifetimeUnique
          );
          if (nextMilestone !== null) {
            const milestoneEventId = makeFollowerMilestoneEventId(targetUid, nextMilestone);
            let candidateProfile = txResult.updatedTargetXp;
            const maxAttempts = 3;

            for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
              try {
                const rewardBatch = writeBatch(db);
                stageXpAwardOnBatch(rewardBatch, {
                  targetProfile: candidateProfile,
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
                break;
              } catch {
                if (attempt >= maxAttempts - 1) break;
                const delayMs = 120 + Math.floor(Math.random() * 140);
                await new Promise((resolve) => setTimeout(resolve, delayMs));
                let freshTarget: XpProfile | null = null;
                try {
                  freshTarget = await fetchFreshXpProfile(targetUid);
                } catch {
                  break;
                }
                if (
                  !freshTarget ||
                  (freshTarget.xp === candidateProfile.xp &&
                    freshTarget.weeklyXp === candidateProfile.weeklyXp &&
                    freshTarget.monthlyXp === candidateProfile.monthlyXp)
                ) {
                  break;
                }
                candidateProfile = freshTarget;
              }
            }
          }
        }

        return { ok: true, following: txResult.following };
      } catch (err) {
        console.error('[Follow] Failed to synchronize follow state:', err);
        return {
          ok: false,
          following: false,
          error: 'Could not update follow status right now. Please try again.',
        };
      } finally {
        followInFlightRef.current.delete(targetUid);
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

      if (profiles.length > 0) {
        setCachedXpProfiles((prev) => {
          const next = { ...prev };
          profiles.forEach((p) => {
            next[p.uid] = p;
            attemptedXpUidsRef.current.add(p.uid);
          });
          return next;
        });
        if (period === 'all-time') {
          topCreatorsLoadedRef.current = true;
          setTopCreators(profiles.slice(0, 5));
        }
      }

      const liveOwnXp = ownXpProfileRef.current;
      if (!liveOwnXp) {
        return { rows, currentUserRow: null, outsideTop100: false };
      }

      const ownFound = rows.find((r) => r.profile.uid === liveOwnXp.uid) ?? null;
      if (ownFound) {
        return { rows, currentUserRow: ownFound, outsideTop100: false };
      }

      const ownScore = getLeaderboardScoreForPeriod(liveOwnXp, period, now);
      return {
        rows,
        currentUserRow: {
          rank: rows.length + 1,
          profile: liveOwnXp,
          score: ownScore,
        },
        outsideTop100: rows.length >= 100,
      };
    },
    [getNow]
  );

  // Lookup maps for rendering Role Badges & live counts beside usernames across Slangur
  const xpProfilesByUid = useMemo(() => {
    const map: Record<string, XpProfile> = {};
    topCreators.forEach((p) => {
      map[p.uid] = p;
    });
    Object.values(cachedXpProfiles).forEach((p) => {
      map[p.uid] = p;
    });
    Object.values(watchedXpProfiles).forEach((p) => {
      map[p.uid] = p;
    });
    if (ownXpProfile) {
      map[ownXpProfile.uid] = ownXpProfile;
    }
    return map;
  }, [topCreators, cachedXpProfiles, watchedXpProfiles, ownXpProfile]);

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
      topCreators,
      xpProfilesByUid,
      xpTransactions,
      notifications,
      unreadNotificationsCount,
      dailyChallenges,
      challengesLoading,
      activeCelebration,
      selfClaimDiagnostics,
      istDateKey,
      istWeekKey,
      istMonthKey,
      getXpProfileByUid,
      getXpProfileByUsername,
      loadTopCreators,
      ensureXpProfilesLoaded,
      watchXpProfile,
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
      topCreators,
      xpProfilesByUid,
      xpTransactions,
      notifications,
      unreadNotificationsCount,
      dailyChallenges,
      challengesLoading,
      activeCelebration,
      selfClaimDiagnostics,
      istDateKey,
      istWeekKey,
      istMonthKey,
      getXpProfileByUid,
      getXpProfileByUsername,
      loadTopCreators,
      ensureXpProfilesLoaded,
      watchXpProfile,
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
