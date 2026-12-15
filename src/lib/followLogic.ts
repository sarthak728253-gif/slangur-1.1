export interface FollowActorState {
  followingCount: number;
  hasFollowingDoc: boolean;
}

export interface FollowTargetState {
  followersCount: number;
  lifetimeUniqueFollowers: number;
  hasFollowerDoc: boolean;
  hasUniqueFollowerDoc: boolean;
}

export interface FollowTransitionInput {
  actorUid: string;
  targetUid: string;
  /**
   * Optional explicit target state. When provided, repeated requests for the
   * same state are strictly idempotent no-ops (preventing duplicate follows or
   * double-click race toggles). When omitted, toggles based on `hasFollowerDoc`.
   */
  desiredFollowing?: boolean;
  actor: FollowActorState;
  target: FollowTargetState;
}

export interface FollowTransitionPlan {
  ok: boolean;
  error?: string;
  changed: boolean;
  following: boolean;
  writeFollowerDoc: boolean;
  deleteFollowerDoc: boolean;
  writeFollowingDoc: boolean;
  deleteFollowingDoc: boolean;
  writeUniqueFollowerDoc: boolean;
  updateTargetXp: boolean;
  updateActorXp: boolean;
  nextTargetFollowersCount: number;
  nextTargetLifetimeUniqueFollowers: number;
  nextActorFollowingCount: number;
}

function clampCount(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
}

/**
 * Computes an atomic, idempotent, race-safe follow/unfollow transition plan for
 * both the followed user (`target`) and the acting user (`actor`).
 *
 * Guarantees:
 * - Self-follow is rejected.
 * - Counts never go negative.
 * - Duplicate follow requests never double-increment counters.
 * - Re-following after unfollow increments active `followersCount` by +1 without
 *   double-counting `lifetimeUniqueFollowers`.
 * - Half-synced legacy edges (e.g. `followers/{uid}` exists without
 *   `following/{targetUid}` or vice versa) are healed cleanly without drifting
 *   unrelated counters.
 */
export function computeFollowTransition(input: FollowTransitionInput): FollowTransitionPlan {
  const actorUid = input.actorUid.trim();
  const targetUid = input.targetUid.trim();

  const curTargetFollowers = clampCount(input.target.followersCount);
  const curTargetLifetimeUnique = clampCount(input.target.lifetimeUniqueFollowers);
  const curActorFollowing = clampCount(input.actor.followingCount);

  if (!actorUid || !targetUid) {
    return {
      ok: false,
      error: 'Valid user IDs are required.',
      changed: false,
      following: input.target.hasFollowerDoc,
      writeFollowerDoc: false,
      deleteFollowerDoc: false,
      writeFollowingDoc: false,
      deleteFollowingDoc: false,
      writeUniqueFollowerDoc: false,
      updateTargetXp: false,
      updateActorXp: false,
      nextTargetFollowersCount: curTargetFollowers,
      nextTargetLifetimeUniqueFollowers: curTargetLifetimeUnique,
      nextActorFollowingCount: curActorFollowing,
    };
  }

  if (actorUid === targetUid) {
    return {
      ok: false,
      error: 'You cannot follow yourself.',
      changed: false,
      following: false,
      writeFollowerDoc: false,
      deleteFollowerDoc: false,
      writeFollowingDoc: false,
      deleteFollowingDoc: false,
      writeUniqueFollowerDoc: false,
      updateTargetXp: false,
      updateActorXp: false,
      nextTargetFollowersCount: curTargetFollowers,
      nextTargetLifetimeUniqueFollowers: curTargetLifetimeUnique,
      nextActorFollowingCount: curActorFollowing,
    };
  }

  const wantFollow =
    typeof input.desiredFollowing === 'boolean'
      ? input.desiredFollowing
      : !input.target.hasFollowerDoc;

  if (wantFollow) {
    const writeFollowerDoc = !input.target.hasFollowerDoc;
    const writeFollowingDoc = !input.actor.hasFollowingDoc;
    const writeUniqueFollowerDoc = !input.target.hasUniqueFollowerDoc;

    // Already completely following -> strict idempotent no-op
    if (!writeFollowerDoc && !writeFollowingDoc && !writeUniqueFollowerDoc) {
      return {
        ok: true,
        changed: false,
        following: true,
        writeFollowerDoc: false,
        deleteFollowerDoc: false,
        writeFollowingDoc: false,
        deleteFollowingDoc: false,
        writeUniqueFollowerDoc: false,
        updateTargetXp: false,
        updateActorXp: false,
        nextTargetFollowersCount: curTargetFollowers,
        nextTargetLifetimeUniqueFollowers: curTargetLifetimeUnique,
        nextActorFollowingCount: curActorFollowing,
      };
    }

    const nextTargetFollowersCount = writeFollowerDoc
      ? curTargetFollowers + 1
      : curTargetFollowers;
    const nextTargetLifetimeUniqueFollowers =
      writeFollowerDoc && writeUniqueFollowerDoc
        ? curTargetLifetimeUnique + 1
        : curTargetLifetimeUnique;
    const nextActorFollowingCount = writeFollowingDoc
      ? curActorFollowing + 1
      : curActorFollowing;

    return {
      ok: true,
      changed: true,
      following: true,
      writeFollowerDoc,
      deleteFollowerDoc: false,
      writeFollowingDoc,
      deleteFollowingDoc: false,
      writeUniqueFollowerDoc,
      updateTargetXp: writeFollowerDoc,
      updateActorXp: writeFollowingDoc,
      nextTargetFollowersCount,
      nextTargetLifetimeUniqueFollowers,
      nextActorFollowingCount,
    };
  }

  // Unfollow path
  const deleteFollowerDoc = input.target.hasFollowerDoc;
  const deleteFollowingDoc = input.actor.hasFollowingDoc;

  if (!deleteFollowerDoc && !deleteFollowingDoc) {
    return {
      ok: true,
      changed: false,
      following: false,
      writeFollowerDoc: false,
      deleteFollowerDoc: false,
      writeFollowingDoc: false,
      deleteFollowingDoc: false,
      writeUniqueFollowerDoc: false,
      updateTargetXp: false,
      updateActorXp: false,
      nextTargetFollowersCount: curTargetFollowers,
      nextTargetLifetimeUniqueFollowers: curTargetLifetimeUnique,
      nextActorFollowingCount: curActorFollowing,
    };
  }

  const nextTargetFollowersCount = deleteFollowerDoc
    ? Math.max(0, curTargetFollowers - 1)
    : curTargetFollowers;
  const nextActorFollowingCount = deleteFollowingDoc
    ? Math.max(0, curActorFollowing - 1)
    : curActorFollowing;

  return {
    ok: true,
    changed: true,
    following: false,
    writeFollowerDoc: false,
    deleteFollowerDoc,
    writeFollowingDoc: false,
    deleteFollowingDoc,
    writeUniqueFollowerDoc: false,
    updateTargetXp: deleteFollowerDoc,
    updateActorXp: deleteFollowingDoc,
    nextTargetFollowersCount,
    nextTargetLifetimeUniqueFollowers: curTargetLifetimeUnique,
    nextActorFollowingCount,
  };
}

export interface ReconcileCountsInput {
  storedFollowersCount: number;
  storedLifetimeUniqueFollowers: number;
  storedFollowingCount: number;
  hasFollowingCountField: boolean;
  hasReconciledFlag: boolean;
  actualFollowerUids: string[];
  actualFollowingUids: string[];
}

export interface ReconcileCountsResult {
  needsReconcile: boolean;
  followersCount: number;
  lifetimeUniqueFollowers: number;
  followingCount: number;
  /**
   * Witness UID required by Firestore rules whenever reconciliation increases
   * `followersCount` (a real follower UID) or `followingCount` (a real followed UID).
   */
  witnessUid: string;
}

/**
 * Safely reconciles an existing account's stored `followersCount` and
 * `followingCount` against actual relationship documents without blindly
 * resetting counts or decreasing lifetime unique follower achievements.
 */
export function computeReconciledCounts(input: ReconcileCountsInput): ReconcileCountsResult {
  const storedFollowers = clampCount(input.storedFollowersCount);
  const storedLifetimeUnique = clampCount(input.storedLifetimeUniqueFollowers);
  const storedFollowing = clampCount(input.storedFollowingCount);

  const uniqueFollowerIds = Array.from(
    new Set(input.actualFollowerUids.map((id) => id.trim()).filter(Boolean))
  );
  const uniqueFollowingIds = Array.from(
    new Set(input.actualFollowingUids.map((id) => id.trim()).filter(Boolean))
  );

  // If the subcollection hit the 100-doc query bound and the stored count is
  // already higher, preserve the higher stored count rather than truncating it.
  const reconciledFollowers =
    uniqueFollowerIds.length >= 100 && storedFollowers > uniqueFollowerIds.length
      ? storedFollowers
      : uniqueFollowerIds.length;

  const reconciledFollowing =
    uniqueFollowingIds.length >= 100 && storedFollowing > uniqueFollowingIds.length
      ? storedFollowing
      : uniqueFollowingIds.length;

  const reconciledLifetimeUnique = Math.max(storedLifetimeUnique, reconciledFollowers);

  const needsReconcile =
    !input.hasReconciledFlag ||
    !input.hasFollowingCountField ||
    storedFollowers !== reconciledFollowers ||
    storedLifetimeUnique !== reconciledLifetimeUnique ||
    storedFollowing !== reconciledFollowing;

  let witnessUid = '';
  if (reconciledFollowers > storedFollowers && uniqueFollowerIds.length > 0) {
    witnessUid = uniqueFollowerIds[0];
  } else if (
    reconciledFollowing > (input.hasFollowingCountField ? storedFollowing : 0) &&
    uniqueFollowingIds.length > 0
  ) {
    witnessUid = uniqueFollowingIds[0];
  }

  return {
    needsReconcile,
    followersCount: reconciledFollowers,
    lifetimeUniqueFollowers: reconciledLifetimeUnique,
    followingCount: reconciledFollowing,
    witnessUid,
  };
}
