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
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { SEED_SLANG_ENTRIES, SEED_USERS } from '../data/seedData';
import { auth, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import {
  applyVoteTransition,
  createUniqueSlug,
  isValidEditorialImageUrl,
  normalizeTerm,
  validateCommentBody,
  validateSlangSubmission,
  validateUsername,
} from '../lib/slangLogic';
import {
  makePublishEventId,
  makeRaiseMilestoneEventId,
  RAISE_MILESTONE_THRESHOLD,
  XP_REWARDS,
} from '../lib/xpLogic';
import { getSyncedNow, syncServerTime } from '../lib/serverTime';
import {
  buildInitialXpProfilePayload,
  ensureXpProfileExists,
  fetchFreshXpProfile,
  parseXpProfileDoc,
  stageXpAwardOnBatch,
} from '../lib/xpWriter';
import { XpProfile } from '../types/xp';
import {
  CommentRecord,
  ReportRecord,
  ReportStatus,
  SavedSlangRecord,
  SlangCategory,
  SlangEntry,
  SlangSubmissionInput,
  UserProfile,
  ValidationResult,
  VoteMap,
} from '../types/slang';

const BOOTSTRAPPED_ADMIN_EMAIL = 'sarthak728253@gmail.com';

interface SlangContextValue {
  entries: SlangEntry[];
  cloudEntries: SlangEntry[];
  users: UserProfile[];
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  currentUser: UserProfile | null;
  isAdmin: boolean;
  currentUserVotes: VoteMap;
  savedSlangIds: Record<string, boolean>;
  savedRecords: SavedSlangRecord[];
  followingUids: string[];
  feedVersion: number;
  reports: ReportRecord[];
  adminReports: ReportRecord[];
  adminComments: CommentRecord[];
  authModalOpen: boolean;
  authModalReason: string | null;
  needsOnboarding: boolean;
  suggestedUsername: string;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signOutUser: () => Promise<void>;
  completeOnboarding: (input: {
    username: string;
    bio: string;
    isPublic: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  voteOnSlang: (slangId: string) => Promise<void>;
  toggleSaveSlang: (entry: SlangEntry) => Promise<{ ok: boolean; saved: boolean }>;
  submitSlang: (input: SlangSubmissionInput) => Promise<{
    entry?: SlangEntry;
    xpAwarded?: number;
    validation: ValidationResult;
  }>;
  reportSlang: (slangId: string, reason: string, details: string) => Promise<boolean>;
  postComment: (input: {
    slangId: string;
    slangSlug: string;
    slangTerm: string;
    body: string;
    parentId?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteComment: (commentId: string) => Promise<{ ok: boolean; error?: string }>;
  moderateReport: (
    reportId: string,
    status: ReportStatus,
    resolutionNote?: string
  ) => Promise<boolean>;
  deleteSlangEntry: (slangId: string) => Promise<boolean>;
  updateSlangImage: (
    slangId: string,
    imageUrl: string | null,
    imageCaption?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  removeSlangAndResolveReport: (
    slangId: string,
    reportId: string,
    resolutionNote?: string
  ) => Promise<boolean>;
  updateCurrentUserProfile: (updates: {
    username: string;
    bio: string;
    isPublic: boolean;
    avatarUrl?: string | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  getUserByUsername: (username: string) => UserProfile | undefined;
  resolveProfileByUsername: (username: string) => Promise<UserProfile | null>;
  getSlangBySlug: (slug: string) => SlangEntry | undefined;
  resolveSlangBySlug: (slug: string) => Promise<SlangEntry | null>;
  fetchCloudSlangByCreator: (creatorUid: string) => Promise<SlangEntry[]>;
  fetchCloudSlangByCategory: (category: SlangCategory, maxCount?: number) => Promise<SlangEntry[]>;
  registerCloudEntries: (items: SlangEntry[]) => void;
  patchCachedCloudEntry: (slangId: string, updater: (prev: SlangEntry) => SlangEntry) => void;
  watchSlangArchive: () => () => void;
  ensureSlangArchiveLoaded: () => Promise<void>;
  watchAdminQueues: () => () => void;
  hasReportedSlang: (slangId: string) => boolean;
}

const SlangContext = createContext<SlangContextValue | null>(null);

const ACCENT_CYCLE: Array<'pink' | 'blue' | 'mint' | 'acid'> = ['pink', 'blue', 'mint', 'acid'];

export function toIsoDate(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value) {
    return value;
  }
  return new Date().toISOString();
}

function sanitizeImageUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  return isValidEditorialImageUrl(trimmed) ? trimmed : '';
}

function suggestHandleFromUser(user: FirebaseUser | null): string {
  if (!user) return '';
  const base = (user.displayName || user.email?.split('@')[0] || 'slangur')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 18);
  return base.length >= 3 ? base : `slang.${user.uid.slice(0, 5).toLowerCase()}`;
}

function mapSlangSnapshotDoc(snap: QueryDocumentSnapshot<DocumentData>): SlangEntry {
  const d = snap.data();
  return {
    id: snap.id,
    slug: String(d.slug ?? snap.id),
    term: String(d.term ?? ''),
    definition: String(d.definition ?? ''),
    example: d.example ? String(d.example) : undefined,
    category: d.category as SlangCategory,
    creatorUid: d.creatorUid ? String(d.creatorUid) : undefined,
    creatorUsername: String(d.creatorUsername ?? 'member'),
    createdAt: toIsoDate(d.createdAt),
    imageUrl: d.imageUrl ? String(d.imageUrl) : undefined,
    imageCaption: d.imageCaption ? String(d.imageCaption) : undefined,
    score: typeof d.score === 'number' ? d.score : 0,
    uniqueRaisesCount: typeof d.uniqueRaisesCount === 'number' ? d.uniqueRaisesCount : 0,
    commentsCount: typeof d.commentsCount === 'number' ? d.commentsCount : 0,
    sharesCount: typeof d.sharesCount === 'number' ? d.sharesCount : 0,
    lastEngagementAt: d.lastEngagementAt ? toIsoDate(d.lastEngagementAt) : undefined,
    accentColor: (d.accentColor as SlangEntry['accentColor']) ?? 'pink',
    isCloud: true,
  };
}

function mergeCloudEntryLists(existing: SlangEntry[], incoming: SlangEntry[]): SlangEntry[] {
  if (incoming.length === 0) return existing;
  const byId = new Map<string, SlangEntry>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

export function SlangProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [ownProfile, setOwnProfile] = useState<UserProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);

  const [cloudEntries, setCloudEntries] = useState<SlangEntry[]>([]);
  const [resolvedProfilesByLower, setResolvedProfilesByLower] = useState<
    Record<string, UserProfile>
  >({});
  const [cloudVotes, setCloudVotes] = useState<VoteMap>({});
  const [legacyCloudDownIds, setLegacyCloudDownIds] = useState<Record<string, boolean>>({});
  const [editorialVotes, setEditorialVotes] = useState<VoteMap>({});
  const [savedRecords, setSavedRecords] = useState<SavedSlangRecord[]>([]);
  const [followingUids, setFollowingUids] = useState<string[]>([]);
  const [feedVersion, setFeedVersion] = useState(0);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [adminReports, setAdminReports] = useState<ReportRecord[]>([]);
  const [adminComments, setAdminComments] = useState<CommentRecord[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [pendingError, setPendingError] = useState<Error | null>(null);

  const archiveWatchCountRef = useRef(0);
  const archiveUnsubRef = useRef<(() => void) | null>(null);
  const archiveLoadedRef = useRef(false);
  const archiveLoadPromiseRef = useRef<Promise<void> | null>(null);

  const adminWatchCountRef = useRef(0);
  const adminQueuesActiveRef = useRef(false);
  const [adminWatchTrigger, setAdminWatchTrigger] = useState(0);

  const slugMissesRef = useRef<Set<string>>(new Set());
  const creatorFetchedRef = useRef<Set<string>>(new Set());
  const categoryFetchedRef = useRef<Set<string>>(new Set());
  const resolvedProfilesRef = useRef<Record<string, UserProfile>>({});
  resolvedProfilesRef.current = resolvedProfilesByLower;

  if (pendingError) {
    throw pendingError;
  }

  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL || hasAdminDoc)
  );

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setOwnProfile(null);
        setProfileLoaded(true);
        setHasAdminDoc(false);
        setCloudVotes({});
        setLegacyCloudDownIds({});
        setEditorialVotes({});
        setSavedRecords([]);
        setFollowingUids([]);
        setReports([]);
        setAdminReports([]);
        setAdminComments([]);
      } else {
        setProfileLoaded(false);
      }
    });
    return unsubscribe;
  }, []);

  // 1b. Optional /admins/{uid} membership lookup for signed-in user
  const authUid = firebaseUser?.uid ?? null;
  const authEmail = firebaseUser?.email?.toLowerCase() ?? '';
  const authEmailVerified = Boolean(firebaseUser?.emailVerified);

  useEffect(() => {
    if (!authReady || !authUid || !authEmailVerified) {
      setHasAdminDoc(false);
      return;
    }
    if (authEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
      setHasAdminDoc(true);
      return;
    }

    let cancelled = false;
    getDoc(doc(db, 'admins', authUid))
      .then((snap) => {
        if (!cancelled) setHasAdminDoc(snap.exists());
      })
      .catch(() => {
        if (!cancelled) setHasAdminDoc(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, authUid, authEmail, authEmailVerified]);

  // 2. Shared cloud entry cache helpers + route-scoped archive listener (only mounted on Explore/Admin)
  const registerCloudEntries = useCallback((items: SlangEntry[]) => {
    const cloudOnly = items.filter((item) => item.isCloud);
    if (cloudOnly.length === 0) return;
    setCloudEntries((prev) => mergeCloudEntryLists(prev, cloudOnly));
  }, []);

  const patchCachedCloudEntry = useCallback(
    (slangId: string, updater: (prev: SlangEntry) => SlangEntry) => {
      setCloudEntries((prev) =>
        prev.map((item) => (item.id === slangId ? updater(item) : item))
      );
    },
    []
  );

  const watchSlangArchive = useCallback(() => {
    archiveWatchCountRef.current += 1;
    if (!archiveUnsubRef.current) {
      const slangPath = 'slang';
      const q = query(collection(db, slangPath), orderBy('createdAt', 'desc'), limit(50));
      archiveUnsubRef.current = onSnapshot(
        q,
        (snapshot) => {
          archiveLoadedRef.current = true;
          const docs = snapshot.docs.map(mapSlangSnapshotDoc);
          setCloudEntries((prev) => mergeCloudEntryLists(prev, docs));
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, slangPath);
          } catch (err) {
            setPendingError(err as Error);
          }
        }
      );
    }

    return () => {
      archiveWatchCountRef.current = Math.max(0, archiveWatchCountRef.current - 1);
      if (archiveWatchCountRef.current === 0 && archiveUnsubRef.current) {
        archiveUnsubRef.current();
        archiveUnsubRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (archiveUnsubRef.current) {
        archiveUnsubRef.current();
        archiveUnsubRef.current = null;
      }
      archiveWatchCountRef.current = 0;
    };
  }, []);

  const ensureSlangArchiveLoaded = useCallback(async () => {
    if (archiveLoadedRef.current || archiveUnsubRef.current) return;
    if (archiveLoadPromiseRef.current) {
      await archiveLoadPromiseRef.current;
      return;
    }

    const p = getDocs(query(collection(db, 'slang'), orderBy('createdAt', 'desc'), limit(50)))
      .then((snapshot) => {
        archiveLoadedRef.current = true;
        const docs = snapshot.docs.map(mapSlangSnapshotDoc);
        setCloudEntries((prev) => mergeCloudEntryLists(prev, docs));
      })
      .catch(() => {
        // Non-fatal: keep cached/seed entries usable
      })
      .finally(() => {
        archiveLoadPromiseRef.current = null;
      });

    archiveLoadPromiseRef.current = p;
    await p;
  }, []);

  // 4. Signed-in user's own profile, votes, editorial votes, and filed reports
  const uid = firebaseUser?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;

    const profilePath = `profiles/${uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setOwnProfile({
            id: snap.id,
            username: String(d.username ?? ''),
            bio: String(d.bio ?? ''),
            avatarUrl: d.avatarUrl ? String(d.avatarUrl) : null,
            joinedAt: toIsoDate(d.createdAt),
            isPublic: Boolean(d.isPublic),
          });
        } else {
          setOwnProfile(null);
        }
        setProfileLoaded(true);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, profilePath);
        } catch (err) {
          setPendingError(err as Error);
        }
      }
    );

    const votesPath = `profiles/${uid}/votes`;
    const unsubVotes = onSnapshot(
      query(collection(db, 'profiles', uid, 'votes'), limit(200)),
      (snapshot) => {
        const map: VoteMap = {};
        const legacyDown: Record<string, boolean> = {};
        snapshot.forEach((snap) => {
          const dir = snap.data().direction;
          if (dir === 'up') {
            map[snap.id] = 'up';
          } else if (dir === 'down') {
            legacyDown[snap.id] = true;
          }
        });
        setCloudVotes(map);
        setLegacyCloudDownIds(legacyDown);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, votesPath);
        } catch (err) {
          setPendingError(err as Error);
        }
      }
    );

    const editorialVotesPath = `profiles/${uid}/editorialVotes`;
    const unsubEditorialVotes = onSnapshot(
      query(collection(db, 'profiles', uid, 'editorialVotes'), limit(100)),
      (snapshot) => {
        const map: VoteMap = {};
        snapshot.forEach((snap) => {
          const dir = snap.data().direction;
          if (dir === 'up') {
            map[snap.id] = 'up';
          }
        });
        setEditorialVotes(map);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, editorialVotesPath);
        } catch (err) {
          setPendingError(err as Error);
        }
      }
    );

    const reportsPath = 'reports';
    const unsubReports = onSnapshot(
      query(collection(db, reportsPath), where('reporterUid', '==', uid), limit(50)),
      (snapshot) => {
        const list: ReportRecord[] = snapshot.docs.map((snap) => {
          const d = snap.data();
          return {
            id: snap.id,
            slangId: String(d.slangId ?? ''),
            slangTerm: String(d.slangTerm ?? ''),
            reason: String(d.reason ?? ''),
            details: String(d.details ?? ''),
            reportedBy: String(d.reporterUsername ?? ''),
            reporterUid: String(d.reporterUid ?? ''),
            status: (d.status as ReportStatus) || 'open',
            reviewedByUid: d.reviewedByUid ? String(d.reviewedByUid) : '',
            resolutionNote: d.resolutionNote ? String(d.resolutionNote) : '',
            createdAt: toIsoDate(d.createdAt),
            updatedAt: d.updatedAt ? toIsoDate(d.updatedAt) : undefined,
          };
        });
        setReports(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, reportsPath);
        } catch (err) {
          setPendingError(err as Error);
        }
      }
    );

    const unsubSaved = onSnapshot(
      query(collection(db, 'profiles', uid, 'savedSlang'), limit(100)),
      (snapshot) => {
        const list: SavedSlangRecord[] = snapshot.docs
          .map((snap) => {
            const d = snap.data();
            return {
              uid: String(d.uid ?? uid),
              slangId: String(d.slangId ?? snap.id),
              slug: String(d.slug ?? ''),
              term: String(d.term ?? ''),
              createdAt: toIsoDate(d.createdAt),
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        setSavedRecords(list);
      },
      () => {
        // Non-fatal
      }
    );

    const unsubFollowing = onSnapshot(
      query(collection(db, 'profiles', uid, 'following'), limit(100)),
      (snapshot) => {
        setFollowingUids(snapshot.docs.map((snap) => snap.id));
      },
      () => {
        // Non-fatal
      }
    );

    return () => {
      unsubProfile();
      unsubVotes();
      unsubEditorialVotes();
      unsubReports();
      unsubSaved();
      unsubFollowing();
    };
  }, [authReady, uid]);

  // 5. Admin-only real-time moderation queues (mounted only while /admin is open)
  const watchAdminQueues = useCallback(() => {
    adminWatchCountRef.current += 1;
    if (!adminQueuesActiveRef.current) {
      adminQueuesActiveRef.current = true;
      setAdminWatchTrigger((v) => v + 1);
    }

    return () => {
      adminWatchCountRef.current = Math.max(0, adminWatchCountRef.current - 1);
      if (adminWatchCountRef.current === 0 && adminQueuesActiveRef.current) {
        adminQueuesActiveRef.current = false;
        setAdminWatchTrigger((v) => v + 1);
      }
    };
  }, []);

  useEffect(() => {
    if (!authReady || !isAdmin || !adminQueuesActiveRef.current) {
      setAdminReports([]);
      setAdminComments([]);
      return;
    }

    const unsubAdminReports = onSnapshot(
      query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        const list: ReportRecord[] = snapshot.docs.map((snap) => {
          const d = snap.data();
          return {
            id: snap.id,
            slangId: String(d.slangId ?? ''),
            slangTerm: String(d.slangTerm ?? ''),
            reason: String(d.reason ?? ''),
            details: String(d.details ?? ''),
            reportedBy: String(d.reporterUsername ?? ''),
            reporterUid: String(d.reporterUid ?? ''),
            status: (d.status as ReportStatus) || 'open',
            reviewedByUid: d.reviewedByUid ? String(d.reviewedByUid) : '',
            resolutionNote: d.resolutionNote ? String(d.resolutionNote) : '',
            createdAt: toIsoDate(d.createdAt),
            updatedAt: d.updatedAt ? toIsoDate(d.updatedAt) : undefined,
          };
        });
        setAdminReports(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'reports');
        } catch (err) {
          setPendingError(err as Error);
        }
      }
    );

    const unsubAdminComments = onSnapshot(
      query(collection(db, 'comments'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        const list: CommentRecord[] = snapshot.docs.map((snap) => {
          const d = snap.data();
          return {
            id: snap.id,
            slangId: String(d.slangId ?? ''),
            slangSlug: String(d.slangSlug ?? ''),
            slangTerm: String(d.slangTerm ?? ''),
            parentId: String(d.parentId ?? ''),
            authorUid: String(d.authorUid ?? ''),
            authorUsername: String(d.authorUsername ?? 'member'),
            body: String(d.body ?? ''),
            createdAt: toIsoDate(d.createdAt),
            updatedAt: toIsoDate(d.updatedAt),
          };
        });
        setAdminComments(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'comments');
        } catch (err) {
          setPendingError(err as Error);
        }
      }
    );

    return () => {
      unsubAdminReports();
      unsubAdminComments();
    };
  }, [authReady, isAdmin, adminWatchTrigger]);

  // Merge cached/live Firestore slang entries with bundled inaugural editorial entries
  const entries = useMemo<SlangEntry[]>(() => {
    const cloudSlugs = new Set(cloudEntries.map((e) => e.slug.toLowerCase()));
    const bundledWithUserVotes = SEED_SLANG_ENTRIES.filter(
      (seed) => !cloudSlugs.has(seed.slug.toLowerCase())
    ).map((seed) => {
      const vote = editorialVotes[seed.id];
      const delta = vote === 'up' ? 1 : 0;
      return {
        ...seed,
        score: seed.score + delta,
        isCloud: false,
      };
    });
    return [...cloudEntries, ...bundledWithUserVotes];
  }, [cloudEntries, editorialVotes]);

  const users = useMemo<UserProfile[]>(() => {
    const byLower = new Map<string, UserProfile>();
    SEED_USERS.forEach((u) => byLower.set(u.username.toLowerCase(), u));
    Object.values(resolvedProfilesByLower).forEach((u) =>
      byLower.set(u.username.toLowerCase(), u)
    );
    if (ownProfile) {
      byLower.set(ownProfile.username.toLowerCase(), ownProfile);
    }
    return Array.from(byLower.values());
  }, [resolvedProfilesByLower, ownProfile]);

  const currentUserVotes = useMemo<VoteMap>(
    () => ({ ...editorialVotes, ...cloudVotes }),
    [editorialVotes, cloudVotes]
  );

  const savedSlangIds = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    savedRecords.forEach((rec) => {
      map[rec.slangId] = true;
    });
    return map;
  }, [savedRecords]);

  const needsOnboarding = Boolean(authReady && firebaseUser && profileLoaded && !ownProfile);
  const suggestedUsername = useMemo(() => suggestHandleFromUser(firebaseUser), [firebaseUser]);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      setAuthModalReason(null);
      return { ok: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        return { ok: false, error: 'Sign-in window was closed before finishing.' };
      }
      if (msg.includes('popup-blocked')) {
        return {
          ok: false,
          error: 'Your browser blocked the sign-in popup. Please allow popups and try again.',
        };
      }
      return { ok: false, error: 'Could not sign in with Google right now. Please try again.' };
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setAuthModalOpen(false);
    setAuthModalReason(null);
  }, []);

  const completeOnboarding = useCallback(
    async (input: { username: string; bio: string; isPublic: boolean }) => {
      if (!firebaseUser) {
        return { ok: false, error: 'Please sign in with Google first.' };
      }
      const cleanUsername = input.username.trim().replace(/^@/, '');
      const validationErr = validateUsername(cleanUsername);
      if (validationErr) {
        return { ok: false, error: validationErr };
      }

      const usernameLower = cleanUsername.toLowerCase();
      const reservedBySeed = SEED_USERS.some(
        (u) => u.username.toLowerCase() === usernameLower
      );
      if (reservedBySeed) {
        return { ok: false, error: 'That handle is already taken. Try another one.' };
      }

      const usernameDocPath = `usernames/${usernameLower}`;
      try {
        const existingClaim = await getDoc(doc(db, 'usernames', usernameLower));
        if (existingClaim.exists() && existingClaim.data().uid !== firebaseUser.uid) {
          return { ok: false, error: 'That handle is already taken. Try another one.' };
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, usernameDocPath);
      }

      const batch = writeBatch(db);
      const profileRef = doc(db, 'profiles', firebaseUser.uid);
      const claimRef = doc(db, 'usernames', usernameLower);

      batch.set(claimRef, {
        uid: firebaseUser.uid,
        username: cleanUsername,
        createdAt: serverTimestamp(),
      });

      const safeAvatarUrl = sanitizeImageUrl(firebaseUser.photoURL);
      batch.set(profileRef, {
        uid: firebaseUser.uid,
        username: cleanUsername,
        usernameLower,
        bio: input.bio.trim().slice(0, 180),
        avatarUrl: safeAvatarUrl,
        isPublic: input.isPublic,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const now = getSyncedNow();
      batch.set(
        doc(db, 'xpProfiles', firebaseUser.uid),
        buildInitialXpProfilePayload(
          firebaseUser.uid,
          cleanUsername,
          safeAvatarUrl,
          now
        )
      );

      try {
        await batch.commit();
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `profiles/${firebaseUser.uid}`);
      }
    },
    [firebaseUser]
  );

  const voteOnSlang = useCallback(
    async (slangId: string) => {
      if (!firebaseUser) {
        openAuthModal('Sign in with Google to raise slang words.');
        return;
      }
      if (!ownProfile) {
        return;
      }

      const target = entries.find((e) => e.id === slangId);
      if (!target) return;

      if (target.isCloud) {
        // Users cannot raise their own slang
        if (target.creatorUid === firebaseUser.uid) {
          return;
        }

        const currentVote: 'up' | 'down' | undefined =
          cloudVotes[slangId] === 'up'
            ? 'up'
            : legacyCloudDownIds[slangId]
              ? 'down'
              : undefined;
        const { nextVote, nextScore } = applyVoteTransition(currentVote, target.score);

        const becomingRaise = nextVote === 'up' && currentVote !== 'up';
        const prevUnique = target.uniqueRaisesCount ?? 0;
        let isFirstUniqueRaise = false;

        if (becomingRaise) {
          try {
            const uniqueSnap = await getDoc(
              doc(db, 'slang', slangId, 'uniqueRaisers', firebaseUser.uid)
            );
            isFirstUniqueRaise = !uniqueSnap.exists();
          } catch {
            isFirstUniqueRaise = false;
          }
        }

        const nextUnique = isFirstUniqueRaise ? prevUnique + 1 : prevUnique;

        const batch = writeBatch(db);
        const slangRef = doc(db, 'slang', slangId);
        const voteRef = doc(db, 'profiles', firebaseUser.uid, 'votes', slangId);

        batch.update(slangRef, {
          score: nextScore,
          uniqueRaisesCount: nextUnique,
          lastEngagementAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (nextVote) {
          batch.set(voteRef, {
            uid: firebaseUser.uid,
            slangId,
            direction: nextVote,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(voteRef);
        }

        if (isFirstUniqueRaise) {
          batch.set(doc(db, 'slang', slangId, 'uniqueRaisers', firebaseUser.uid), {
            uid: firebaseUser.uid,
            slangId,
            createdAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
          patchCachedCloudEntry(slangId, (prev) => ({
            ...prev,
            score: nextScore,
            uniqueRaisesCount: nextUnique,
            lastEngagementAt: new Date().toISOString(),
          }));
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `slang/${slangId}`);
        }

        // Check 10-unique-raises milestone (+20 XP once per slang to original creator)
        // Firestore rules atomically enforce !exists(/xpEvents/raise_milestone_{slangId}) and uniqueRaisesCount >= 10.
        if (
          isFirstUniqueRaise &&
          prevUnique < RAISE_MILESTONE_THRESHOLD &&
          nextUnique >= RAISE_MILESTONE_THRESHOLD &&
          target.creatorUid &&
          target.creatorUid !== firebaseUser.uid
        ) {
          try {
            const milestoneEventId = makeRaiseMilestoneEventId(slangId);
            const creatorXpSnap = await getDoc(doc(db, 'xpProfiles', target.creatorUid));
            if (creatorXpSnap.exists()) {
              const creatorXpProfile = parseXpProfileDoc(
                creatorXpSnap.id,
                creatorXpSnap.data() as Record<string, unknown>
              );
              const rewardBatch = writeBatch(db);
              stageXpAwardOnBatch(rewardBatch, {
                targetProfile: creatorXpProfile,
                actorUid: firebaseUser.uid,
                eventId: milestoneEventId,
                type: 'raise_milestone',
                amount: XP_REWARDS.raise_milestone,
                referenceId: slangId,
                reason: `Your slang "${target.term}" reached 10 unique raises`,
                notificationTitle: '+20 XP — 10 Raises Milestone',
                notificationMessage: `Your slang "${target.term}" reached 10 unique raises! +20 XP`,
                notificationKind: 'milestone',
                notificationLinkTo: `/slang/${target.slug}`,
              });
              await rewardBatch.commit();
            }
          } catch {
            // Non-fatal: vote already succeeded; milestone may already have been claimed concurrently
          }
        }
      } else {
        const currentVote = editorialVotes[slangId];
        const { nextVote } = applyVoteTransition(currentVote, target.score);
        const voteRef = doc(db, 'profiles', firebaseUser.uid, 'editorialVotes', slangId);
        const batch = writeBatch(db);

        if (nextVote) {
          batch.set(voteRef, {
            uid: firebaseUser.uid,
            slangId,
            direction: nextVote,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(voteRef);
        }

        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.WRITE,
            `profiles/${firebaseUser.uid}/editorialVotes/${slangId}`
          );
        }
      }
    },
    [firebaseUser, ownProfile, entries, cloudVotes, legacyCloudDownIds, editorialVotes, openAuthModal]
  );

  const toggleSaveSlang = useCallback(
    async (entry: SlangEntry): Promise<{ ok: boolean; saved: boolean }> => {
      if (!firebaseUser || !ownProfile) {
        openAuthModal('Sign in with Google to save slang words to your profile.');
        return { ok: false, saved: false };
      }
      const saveRef = doc(db, 'profiles', firebaseUser.uid, 'savedSlang', entry.id);
      const isCurrentlySaved = Boolean(savedSlangIds[entry.id]);
      try {
        if (isCurrentlySaved) {
          await deleteDoc(saveRef);
          return { ok: true, saved: false };
        }
        const batch = writeBatch(db);
        batch.set(saveRef, {
          uid: firebaseUser.uid,
          slangId: entry.id,
          slug: entry.slug.slice(0, 60),
          term: entry.term.slice(0, 40),
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        return { ok: true, saved: true };
      } catch (error) {
        handleFirestoreError(
          error,
          isCurrentlySaved ? OperationType.DELETE : OperationType.CREATE,
          `profiles/${firebaseUser.uid}/savedSlang/${entry.id}`
        );
      }
    },
    [firebaseUser, ownProfile, savedSlangIds, openAuthModal]
  );

  const submitSlang = useCallback(
    async (input: SlangSubmissionInput) => {
      if (!firebaseUser || !ownProfile) {
        openAuthModal('Sign in with Google to publish your slang word to Slangur.');
        return {
          validation: {
            valid: false,
            errors: { general: 'Please sign in with Google to publish slang.' },
          },
        };
      }

      const validation = validateSlangSubmission(input, entries);
      if (!validation.valid) {
        return { validation };
      }

      const cleanTerm = input.term.trim().slice(0, 40);
      const termLower = normalizeTerm(input.term).slice(0, 40);

      // Verify against Firestore for duplicate terms even if full archive wasn't mounted globally
      if (termLower) {
        try {
          const dupSnap = await getDocs(
            query(collection(db, 'slang'), where('termLower', '==', termLower), limit(5))
          );
          if (!dupSnap.empty) {
            const dupDoc = mapSlangSnapshotDoc(dupSnap.docs[0]);
            registerCloudEntries([dupDoc]);
            return {
              validation: {
                valid: false,
                duplicateSlug: dupDoc.slug,
                errors: {
                  term: `"${dupDoc.term}" is already on Slangur. Raise the existing entry or pitch a fresh phrase.`,
                },
              },
            };
          }
        } catch {
          // Non-fatal fallback to in-memory validation
        }
      }

      const uniqueSlug = createUniqueSlug(
        input.term,
        entries.map((e) => e.slug)
      );
      const slangId = `slg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const accentColor = ACCENT_CYCLE[entries.length % ACCENT_CYCLE.length];
      const safeImageUrl = sanitizeImageUrl(input.imageUrl);
      const finalTermLower = termLower || uniqueSlug.slice(0, 40);

      await syncServerTime();
      const now = getSyncedNow();

      const xpProfile = await ensureXpProfileExists(
        firebaseUser.uid,
        ownProfile.username,
        ownProfile.avatarUrl,
        now,
        ownProfile.isPublic
      );

      const slangPayload = {
        slug: uniqueSlug,
        term: cleanTerm,
        termLower: finalTermLower,
        definition: input.definition.trim().slice(0, 300),
        example: (input.example ?? '').trim().slice(0, 200),
        category: input.category as SlangCategory,
        creatorUid: firebaseUser.uid,
        creatorUsername: ownProfile.username,
        imageUrl: safeImageUrl,
        imageCaption: (input.imageCaption ?? '').trim().slice(0, 140),
        accentColor,
        score: 0,
        uniqueRaisesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        lastEngagementAt: serverTimestamp(),
        lastActivityId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const commitPublishBatch = async (targetXpProfile: XpProfile | null) => {
        const batch = writeBatch(db);
        const slangRef = doc(db, 'slang', slangId);
        batch.set(slangRef, slangPayload);

        if (targetXpProfile) {
          stageXpAwardOnBatch(batch, {
            targetProfile: targetXpProfile,
            actorUid: firebaseUser.uid,
            eventId: makePublishEventId(slangId),
            type: 'publish_slang',
            amount: XP_REWARDS.publish_slang,
            referenceId: slangId,
            reason: `Published "${cleanTerm}"`,
            notificationTitle: '+50 XP — Slang Published',
            notificationMessage: `You earned 50 XP for publishing "${cleanTerm}"!`,
            notificationKind: 'xp',
            notificationLinkTo: `/slang/${uniqueSlug}`,
            now: getSyncedNow(),
          });
        }

        await batch.commit();
      };

      try {
        await commitPublishBatch(xpProfile);
      } catch (firstError) {
        // Retry once if another XP event (such as daily_login) updated xpProfiles concurrently
        let retriedOk = false;
        if (xpProfile) {
          try {
            const freshXp = await fetchFreshXpProfile(firebaseUser.uid);
            if (
              freshXp &&
              (freshXp.xp !== xpProfile.xp ||
                freshXp.weeklyXp !== xpProfile.weeklyXp ||
                freshXp.monthlyXp !== xpProfile.monthlyXp)
            ) {
              await commitPublishBatch(freshXp);
              retriedOk = true;
            }
          } catch {
            // Fall through to report the original Firestore error
          }
        }
        if (!retriedOk) {
          handleFirestoreError(firstError, OperationType.CREATE, `slang/${slangId}`);
        }
      }

      const createdEntry: SlangEntry = {
        id: slangId,
        slug: uniqueSlug,
        term: cleanTerm,
        definition: input.definition.trim().slice(0, 300),
        example: input.example?.trim() || undefined,
        category: input.category as SlangCategory,
        creatorUid: firebaseUser.uid,
        creatorUsername: ownProfile.username,
        createdAt: new Date().toISOString(),
        imageUrl: safeImageUrl || undefined,
        imageCaption: input.imageCaption?.trim() || undefined,
        accentColor,
        score: 0,
        uniqueRaisesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        lastEngagementAt: new Date().toISOString(),
        isCloud: true,
      };

      slugMissesRef.current.delete(uniqueSlug.toLowerCase());
      registerCloudEntries([createdEntry]);
      setFeedVersion((v) => v + 1);

      return {
        entry: createdEntry,
        xpAwarded: xpProfile ? XP_REWARDS.publish_slang : 0,
        validation,
      };
    },
    [firebaseUser, ownProfile, entries, openAuthModal, registerCloudEntries]
  );

  const reportSlang = useCallback(
    async (slangId: string, reason: string, details: string) => {
      if (!firebaseUser || !ownProfile) {
        openAuthModal('Sign in with Google to report submissions.');
        return false;
      }
      const target = entries.find((e) => e.id === slangId);
      if (!target) return false;

      const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'reports', reportId), {
        slangId,
        slangTerm: target.term.slice(0, 40),
        reason: reason.trim().slice(0, 120),
        details: details.trim().slice(0, 240),
        reporterUid: firebaseUser.uid,
        reporterUsername: ownProfile.username,
        status: 'open',
        reviewedByUid: '',
        resolutionNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
      }
    },
    [firebaseUser, ownProfile, entries, openAuthModal]
  );

  const postComment = useCallback(
    async (input: {
      slangId: string;
      slangSlug: string;
      slangTerm: string;
      body: string;
      parentId?: string;
    }) => {
      if (!firebaseUser || !ownProfile) {
        openAuthModal('Sign in with Google to comment or reply.');
        return { ok: false, error: 'Please sign in with Google to post.' };
      }

      const bodyError = validateCommentBody(input.body);
      if (bodyError) {
        return { ok: false, error: bodyError };
      }

      const commentId = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'comments', commentId), {
        slangId: input.slangId,
        slangSlug: input.slangSlug.slice(0, 60),
        slangTerm: input.slangTerm.slice(0, 40),
        parentId: (input.parentId ?? '').trim(),
        authorUid: firebaseUser.uid,
        authorUsername: ownProfile.username,
        body: input.body.trim().slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Atomically increment denormalized commentsCount on cloud slang docs for zero-read feed counters
      try {
        const slangSnap = await getDoc(doc(db, 'slang', input.slangId));
        if (slangSnap.exists()) {
          const prevCount =
            typeof slangSnap.data().commentsCount === 'number'
              ? slangSnap.data().commentsCount
              : 0;
          batch.update(doc(db, 'slang', input.slangId), {
            commentsCount: prevCount + 1,
            lastActivityId: commentId,
            lastEngagementAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal: still commit comment document
      }

      try {
        await batch.commit();
        patchCachedCloudEntry(input.slangId, (prev) => ({
          ...prev,
          commentsCount: (prev.commentsCount ?? 0) + 1,
          lastEngagementAt: new Date().toISOString(),
        }));
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `comments/${commentId}`);
      }
    },
    [firebaseUser, ownProfile, openAuthModal, patchCachedCloudEntry]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!firebaseUser) {
        return { ok: false, error: 'Sign in required.' };
      }
      try {
        const commentSnap = await getDoc(doc(db, 'comments', commentId));
        const slangId = commentSnap.exists() ? String(commentSnap.data().slangId ?? '') : '';
        if (slangId) {
          const slangSnap = await getDoc(doc(db, 'slang', slangId));
          if (slangSnap.exists()) {
            const prevCount =
              typeof slangSnap.data().commentsCount === 'number'
                ? slangSnap.data().commentsCount
                : 0;
            const nextCount = Math.max(0, prevCount - 1);
            const batch = writeBatch(db);
            batch.delete(doc(db, 'comments', commentId));
            batch.update(doc(db, 'slang', slangId), {
              commentsCount: nextCount,
              lastActivityId: commentId,
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            patchCachedCloudEntry(slangId, (prev) => ({
              ...prev,
              commentsCount: nextCount,
            }));
            return { ok: true };
          }
        }
        await deleteDoc(doc(db, 'comments', commentId));
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `comments/${commentId}`);
      }
    },
    [firebaseUser, patchCachedCloudEntry]
  );

  const moderateReport = useCallback(
    async (reportId: string, status: ReportStatus, resolutionNote = '') => {
      if (!firebaseUser || !isAdmin) return false;
      try {
        await updateDoc(doc(db, 'reports', reportId), {
          status,
          reviewedByUid: firebaseUser.uid,
          resolutionNote: resolutionNote.trim().slice(0, 200),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
      }
    },
    [firebaseUser, isAdmin]
  );

  const deleteSlangEntry = useCallback(
    async (slangId: string) => {
      if (!firebaseUser) return false;
      const target = cloudEntries.find((e) => e.id === slangId);
      const canDelete = isAdmin || (target && target.creatorUid === firebaseUser.uid);
      if (!canDelete) return false;
      try {
        await deleteDoc(doc(db, 'slang', slangId));
        setCloudEntries((prev) => prev.filter((item) => item.id !== slangId));
        setFeedVersion((v) => v + 1);
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `slang/${slangId}`);
      }
    },
    [firebaseUser, isAdmin, cloudEntries]
  );

  const updateSlangImage = useCallback(
    async (slangId: string, imageUrl: string | null, imageCaption = '') => {
      if (!firebaseUser) {
        return { ok: false, error: 'Please sign in with Google first.' };
      }
      const target = cloudEntries.find((e) => e.id === slangId);
      if (!target || target.creatorUid !== firebaseUser.uid) {
        return { ok: false, error: 'Only the creator of this slang entry can update its image.' };
      }

      const cleaned = (imageUrl ?? '').trim();
      if (cleaned && !isValidEditorialImageUrl(cleaned)) {
        return {
          ok: false,
          error: 'Upload an image from your device, paste a valid https:// URL, or remove it.',
        };
      }

      const sanitizedImg = cleaned ? sanitizeImageUrl(cleaned) : '';
      const trimmedCaption = imageCaption.trim().slice(0, 140);
      try {
        await updateDoc(doc(db, 'slang', slangId), {
          imageUrl: sanitizedImg,
          imageCaption: trimmedCaption,
          updatedAt: serverTimestamp(),
        });
        patchCachedCloudEntry(slangId, (prev) => ({
          ...prev,
          imageUrl: sanitizedImg || undefined,
          imageCaption: trimmedCaption || undefined,
        }));
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `slang/${slangId}`);
      }
    },
    [firebaseUser, cloudEntries, patchCachedCloudEntry]
  );

  const removeSlangAndResolveReport = useCallback(
    async (slangId: string, reportId: string, resolutionNote = 'Removed flagged slang entry.') => {
      if (!firebaseUser || !isAdmin) return false;
      const isCloudTarget = cloudEntries.some((e) => e.id === slangId);
      const batch = writeBatch(db);
      if (isCloudTarget) {
        batch.delete(doc(db, 'slang', slangId));
      }
      batch.update(doc(db, 'reports', reportId), {
        status: 'resolved',
        reviewedByUid: firebaseUser.uid,
        resolutionNote: resolutionNote.trim().slice(0, 200),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        if (isCloudTarget) {
          setCloudEntries((prev) => prev.filter((item) => item.id !== slangId));
        }
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `reports/${reportId}`);
      }
    },
    [firebaseUser, isAdmin, cloudEntries]
  );

  const updateCurrentUserProfile = useCallback(
    async (updates: {
      username: string;
      bio: string;
      isPublic: boolean;
      avatarUrl?: string | null;
    }) => {
      if (!firebaseUser || !ownProfile) {
        return { ok: false, error: 'You must be signed in to edit your profile.' };
      }
      const cleanUsername = updates.username.trim().replace(/^@/, '');
      const validationError = validateUsername(cleanUsername);
      if (validationError) {
        return { ok: false, error: validationError };
      }

      const newLower = cleanUsername.toLowerCase();
      const oldLower = ownProfile.username.toLowerCase();
      const usernameChanged = newLower !== oldLower;

      if (usernameChanged) {
        if (SEED_USERS.some((u) => u.username.toLowerCase() === newLower)) {
          return { ok: false, error: 'That username is already taken.' };
        }
        try {
          const existingClaim = await getDoc(doc(db, 'usernames', newLower));
          if (existingClaim.exists() && existingClaim.data().uid !== firebaseUser.uid) {
            return { ok: false, error: 'That username is already taken.' };
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `usernames/${newLower}`);
        }
      }

      const nextAvatar =
        updates.avatarUrl !== undefined
          ? sanitizeImageUrl(updates.avatarUrl)
          : sanitizeImageUrl(ownProfile.avatarUrl);

      const batch = writeBatch(db);
      const profileRef = doc(db, 'profiles', firebaseUser.uid);

      if (usernameChanged) {
        batch.set(doc(db, 'usernames', newLower), {
          uid: firebaseUser.uid,
          username: cleanUsername,
          createdAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'usernames', oldLower));
      }

      batch.update(profileRef, {
        username: cleanUsername,
        usernameLower: newLower,
        bio: updates.bio.trim().slice(0, 180),
        avatarUrl: nextAvatar,
        isPublic: updates.isPublic,
        updatedAt: serverTimestamp(),
      });

      try {
        const xpSnap = await getDoc(doc(db, 'xpProfiles', firebaseUser.uid));
        if (xpSnap.exists()) {
          batch.update(doc(db, 'xpProfiles', firebaseUser.uid), {
            username: cleanUsername,
            avatarUrl: nextAvatar,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Skip XP sync if unavailable
      }

      if (cleanUsername !== ownProfile.username) {
        cloudEntries
          .filter((e) => e.creatorUid === firebaseUser.uid)
          .forEach((e) => {
            batch.update(doc(db, 'slang', e.id), {
              creatorUsername: cleanUsername,
              updatedAt: serverTimestamp(),
            });
          });
      }

      try {
        await batch.commit();
        if (cleanUsername !== ownProfile.username) {
          setCloudEntries((prev) =>
            prev.map((e) =>
              e.creatorUid === firebaseUser.uid ? { ...e, creatorUsername: cleanUsername } : e
            )
          );
        }
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `profiles/${firebaseUser.uid}`);
      }
    },
    [firebaseUser, ownProfile, cloudEntries]
  );

  const getUserByUsername = useCallback(
    (username: string) => {
      const clean = username.replace(/^@/, '').toLowerCase();
      return users.find((u) => u.username.toLowerCase() === clean);
    },
    [users]
  );

  const resolveProfileByUsername = useCallback(
    async (username: string): Promise<UserProfile | null> => {
      const clean = username.trim().replace(/^@/, '').toLowerCase();
      if (!clean) return null;

      const cached = users.find((u) => u.username.toLowerCase() === clean);
      if (cached) return cached;

      const memCached = resolvedProfilesRef.current[clean];
      if (memCached) return memCached;

      try {
        const claimSnap = await getDoc(doc(db, 'usernames', clean));
        if (!claimSnap.exists()) return null;

        const claimData = claimSnap.data();
        const targetUid = String(claimData.uid ?? '');
        if (!targetUid) return null;

        let resolved: UserProfile | null = null;
        try {
          const profileSnap = await getDoc(doc(db, 'profiles', targetUid));
          if (!profileSnap.exists()) return null;
          const d = profileSnap.data();
          resolved = {
            id: profileSnap.id,
            username: String(d.username ?? claimData.username ?? clean),
            bio: String(d.bio ?? ''),
            avatarUrl: d.avatarUrl ? String(d.avatarUrl) : null,
            joinedAt: toIsoDate(d.createdAt),
            isPublic: Boolean(d.isPublic),
          };
        } catch {
          // Profile exists via username claim but is private to non-owners
          resolved = {
            id: targetUid,
            username: String(claimData.username ?? clean),
            bio: '',
            avatarUrl: null,
            joinedAt: toIsoDate(claimData.createdAt),
            isPublic: false,
          };
        }

        if (resolved) {
          setResolvedProfilesByLower((prev) => ({ ...prev, [clean]: resolved }));
        }
        return resolved;
      } catch {
        return null;
      }
    },
    [users]
  );

  const getSlangBySlug = useCallback(
    (slug: string) => {
      return entries.find((e) => e.slug.toLowerCase() === slug.toLowerCase());
    },
    [entries]
  );

  const resolveSlangBySlug = useCallback(
    async (slug: string): Promise<SlangEntry | null> => {
      const cleanSlug = slug.trim().toLowerCase();
      if (!cleanSlug) return null;

      const cached = entries.find((e) => e.slug.toLowerCase() === cleanSlug);
      if (cached) return cached;
      if (slugMissesRef.current.has(cleanSlug)) return null;

      try {
        const snap = await getDocs(
          query(collection(db, 'slang'), where('slug', '==', slug.trim()), limit(1))
        );
        if (snap.empty) {
          slugMissesRef.current.add(cleanSlug);
          return null;
        }
        const entry = mapSlangSnapshotDoc(snap.docs[0]);
        registerCloudEntries([entry]);
        return entry;
      } catch {
        return null;
      }
    },
    [entries, registerCloudEntries]
  );

  const fetchCloudSlangByCreator = useCallback(
    async (creatorUid: string): Promise<SlangEntry[]> => {
      if (!creatorUid || creatorUid.startsWith('usr_')) return [];
      if (creatorFetchedRef.current.has(creatorUid)) {
        return cloudEntries.filter((e) => e.creatorUid === creatorUid);
      }
      try {
        const snap = await getDocs(
          query(collection(db, 'slang'), where('creatorUid', '==', creatorUid), limit(50))
        );
        creatorFetchedRef.current.add(creatorUid);
        const docs = snap.docs.map(mapSlangSnapshotDoc);
        registerCloudEntries(docs);
        return docs;
      } catch {
        return [];
      }
    },
    [cloudEntries, registerCloudEntries]
  );

  const fetchCloudSlangByCategory = useCallback(
    async (category: SlangCategory, maxCount = 4): Promise<SlangEntry[]> => {
      if (categoryFetchedRef.current.has(category)) {
        return cloudEntries.filter((e) => e.category === category).slice(0, maxCount);
      }
      try {
        const snap = await getDocs(
          query(
            collection(db, 'slang'),
            where('category', '==', category),
            orderBy('createdAt', 'desc'),
            limit(Math.min(maxCount, 10))
          )
        );
        categoryFetchedRef.current.add(category);
        const docs = snap.docs.map(mapSlangSnapshotDoc);
        registerCloudEntries(docs);
        return docs;
      } catch {
        return [];
      }
    },
    [cloudEntries, registerCloudEntries]
  );

  const hasReportedSlang = useCallback(
    (slangId: string) => {
      return reports.some((r) => r.slangId === slangId);
    },
    [reports]
  );

  const value = useMemo<SlangContextValue>(
    () => ({
      entries,
      cloudEntries,
      users,
      authReady,
      firebaseUser,
      currentUser: ownProfile,
      isAdmin,
      currentUserVotes,
      savedSlangIds,
      savedRecords,
      followingUids,
      feedVersion,
      reports,
      adminReports,
      adminComments,
      authModalOpen,
      authModalReason,
      needsOnboarding,
      suggestedUsername,
      openAuthModal,
      closeAuthModal,
      signInWithGoogle,
      signOutUser,
      completeOnboarding,
      voteOnSlang,
      toggleSaveSlang,
      submitSlang,
      reportSlang,
      postComment,
      deleteComment,
      moderateReport,
      deleteSlangEntry,
      updateSlangImage,
      removeSlangAndResolveReport,
      updateCurrentUserProfile,
      getUserByUsername,
      resolveProfileByUsername,
      getSlangBySlug,
      resolveSlangBySlug,
      fetchCloudSlangByCreator,
      fetchCloudSlangByCategory,
      registerCloudEntries,
      patchCachedCloudEntry,
      watchSlangArchive,
      ensureSlangArchiveLoaded,
      watchAdminQueues,
      hasReportedSlang,
    }),
    [
      entries,
      cloudEntries,
      users,
      authReady,
      firebaseUser,
      ownProfile,
      isAdmin,
      currentUserVotes,
      savedSlangIds,
      savedRecords,
      followingUids,
      feedVersion,
      reports,
      adminReports,
      adminComments,
      authModalOpen,
      authModalReason,
      needsOnboarding,
      suggestedUsername,
      openAuthModal,
      closeAuthModal,
      signInWithGoogle,
      signOutUser,
      completeOnboarding,
      voteOnSlang,
      toggleSaveSlang,
      submitSlang,
      reportSlang,
      postComment,
      deleteComment,
      moderateReport,
      deleteSlangEntry,
      updateSlangImage,
      removeSlangAndResolveReport,
      updateCurrentUserProfile,
      getUserByUsername,
      resolveProfileByUsername,
      getSlangBySlug,
      resolveSlangBySlug,
      fetchCloudSlangByCreator,
      fetchCloudSlangByCategory,
      registerCloudEntries,
      patchCachedCloudEntry,
      watchSlangArchive,
      ensureSlangArchiveLoaded,
      watchAdminQueues,
      hasReportedSlang,
    ]
  );

  return <SlangContext.Provider value={value}>{children}</SlangContext.Provider>;
}

export function useSlang(): SlangContextValue {
  const ctx = useContext(SlangContext);
  if (!ctx) {
    throw new Error('useSlang must be used inside SlangProvider');
  }
  return ctx;
}
