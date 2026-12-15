import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFollowTransition, computeReconciledCounts } from './followLogic';

interface SimulatedStore {
  followers: Map<string, Set<string>>;
  following: Map<string, Set<string>>;
  uniqueFollowers: Map<string, Set<string>>;
  xpProfiles: Map<
    string,
    { followersCount: number; lifetimeUniqueFollowers: number; followingCount: number }
  >;
}

function createStore(userIds: string[]): SimulatedStore {
  const store: SimulatedStore = {
    followers: new Map(),
    following: new Map(),
    uniqueFollowers: new Map(),
    xpProfiles: new Map(),
  };
  for (const uid of userIds) {
    store.followers.set(uid, new Set());
    store.following.set(uid, new Set());
    store.uniqueFollowers.set(uid, new Set());
    store.xpProfiles.set(uid, {
      followersCount: 0,
      lifetimeUniqueFollowers: 0,
      followingCount: 0,
    });
  }
  return store;
}

function runTransactionalFollow(
  store: SimulatedStore,
  actorUid: string,
  targetUid: string,
  desiredFollowing?: boolean
) {
  const actorProfile = store.xpProfiles.get(actorUid)!;
  const targetProfile = store.xpProfiles.get(targetUid)!;

  const plan = computeFollowTransition({
    actorUid,
    targetUid,
    desiredFollowing,
    actor: {
      followingCount: actorProfile.followingCount,
      hasFollowingDoc: store.following.get(actorUid)!.has(targetUid),
    },
    target: {
      followersCount: targetProfile.followersCount,
      lifetimeUniqueFollowers: targetProfile.lifetimeUniqueFollowers,
      hasFollowerDoc: store.followers.get(targetUid)!.has(actorUid),
      hasUniqueFollowerDoc: store.uniqueFollowers.get(targetUid)!.has(actorUid),
    },
  });

  if (!plan.ok || !plan.changed) return plan;

  if (plan.writeFollowerDoc) store.followers.get(targetUid)!.add(actorUid);
  if (plan.deleteFollowerDoc) store.followers.get(targetUid)!.delete(actorUid);
  if (plan.writeFollowingDoc) store.following.get(actorUid)!.add(targetUid);
  if (plan.deleteFollowingDoc) store.following.get(actorUid)!.delete(targetUid);
  if (plan.writeUniqueFollowerDoc) store.uniqueFollowers.get(targetUid)!.add(actorUid);

  if (plan.updateTargetXp) {
    targetProfile.followersCount = plan.nextTargetFollowersCount;
    targetProfile.lifetimeUniqueFollowers = plan.nextTargetLifetimeUniqueFollowers;
  }
  if (plan.updateActorXp) {
    actorProfile.followingCount = plan.nextActorFollowingCount;
  }

  return plan;
}

test('Scenario 1: User A follows User B increments both follower and following counts by 1', () => {
  const store = createStore(['userA', 'userB']);
  const plan = runTransactionalFollow(store, 'userA', 'userB', true);

  assert.equal(plan.ok, true);
  assert.equal(plan.changed, true);
  assert.equal(plan.following, true);
  assert.equal(store.xpProfiles.get('userB')!.followersCount, 1);
  assert.equal(store.xpProfiles.get('userB')!.lifetimeUniqueFollowers, 1);
  assert.equal(store.xpProfiles.get('userA')!.followingCount, 1);
  assert.equal(store.followers.get('userB')!.has('userA'), true);
  assert.equal(store.following.get('userA')!.has('userB'), true);
});

test('Scenario 2: User A unfollows User B decrements both counts by 1 without going negative', () => {
  const store = createStore(['userA', 'userB']);
  runTransactionalFollow(store, 'userA', 'userB', true);
  const unfollowPlan = runTransactionalFollow(store, 'userA', 'userB', false);

  assert.equal(unfollowPlan.ok, true);
  assert.equal(unfollowPlan.changed, true);
  assert.equal(unfollowPlan.following, false);
  assert.equal(store.xpProfiles.get('userB')!.followersCount, 0);
  assert.equal(store.xpProfiles.get('userA')!.followingCount, 0);
  // Permanent unique follower record is preserved for anti-farming XP rules
  assert.equal(store.xpProfiles.get('userB')!.lifetimeUniqueFollowers, 1);

  // Repeated unfollow cannot produce negative counts
  const extraUnfollow = runTransactionalFollow(store, 'userA', 'userB', false);
  assert.equal(extraUnfollow.ok, true);
  assert.equal(extraUnfollow.changed, false);
  assert.equal(store.xpProfiles.get('userB')!.followersCount, 0);
  assert.equal(store.xpProfiles.get('userA')!.followingCount, 0);
});

test('Scenario 3: User A follows User B again increments active counts by 1 without double-counting lifetime unique', () => {
  const store = createStore(['userA', 'userB']);
  runTransactionalFollow(store, 'userA', 'userB', true);
  runTransactionalFollow(store, 'userA', 'userB', false);
  const refollow = runTransactionalFollow(store, 'userA', 'userB', true);

  assert.equal(refollow.ok, true);
  assert.equal(refollow.changed, true);
  assert.equal(refollow.following, true);
  assert.equal(store.xpProfiles.get('userB')!.followersCount, 1);
  assert.equal(store.xpProfiles.get('userA')!.followingCount, 1);
  assert.equal(store.xpProfiles.get('userB')!.lifetimeUniqueFollowers, 1);
});

test('Scenario 4: User A repeatedly clicks Follow does not duplicate edges or double-increment counts', () => {
  const store = createStore(['userA', 'userB']);
  const first = runTransactionalFollow(store, 'userA', 'userB', true);
  const second = runTransactionalFollow(store, 'userA', 'userB', true);
  const third = runTransactionalFollow(store, 'userA', 'userB', true);

  assert.equal(first.changed, true);
  assert.equal(second.changed, false);
  assert.equal(third.changed, false);
  assert.equal(store.xpProfiles.get('userB')!.followersCount, 1);
  assert.equal(store.xpProfiles.get('userA')!.followingCount, 1);
  assert.equal(store.followers.get('userB')!.size, 1);
  assert.equal(store.following.get('userA')!.size, 1);
});

test('Scenario 5: Two different users follow User B simultaneously (transactional serialization)', () => {
  const store = createStore(['userA', 'userB', 'userC']);
  const p1 = runTransactionalFollow(store, 'userA', 'userB', true);
  const p2 = runTransactionalFollow(store, 'userC', 'userB', true);

  assert.equal(p1.changed, true);
  assert.equal(p2.changed, true);
  assert.equal(store.xpProfiles.get('userB')!.followersCount, 2);
  assert.equal(store.xpProfiles.get('userB')!.lifetimeUniqueFollowers, 2);
  assert.equal(store.xpProfiles.get('userA')!.followingCount, 1);
  assert.equal(store.xpProfiles.get('userC')!.followingCount, 1);
});

test('Scenario 6: Unfollowing an out-of-sync edge at stored count 0 clamps cleanly at 0', () => {
  const plan = computeFollowTransition({
    actorUid: 'userA',
    targetUid: 'userB',
    desiredFollowing: false,
    actor: { followingCount: 0, hasFollowingDoc: true },
    target: {
      followersCount: 0,
      lifetimeUniqueFollowers: 1,
      hasFollowerDoc: true,
      hasUniqueFollowerDoc: true,
    },
  });

  assert.equal(plan.ok, true);
  assert.equal(plan.changed, true);
  assert.equal(plan.nextTargetFollowersCount, 0);
  assert.equal(plan.nextActorFollowingCount, 0);
});

test('Scenario 7: Self-follow is strictly rejected', () => {
  const plan = computeFollowTransition({
    actorUid: 'userA',
    targetUid: 'userA',
    desiredFollowing: true,
    actor: { followingCount: 0, hasFollowingDoc: false },
    target: {
      followersCount: 0,
      lifetimeUniqueFollowers: 0,
      hasFollowerDoc: false,
      hasUniqueFollowerDoc: false,
    },
  });

  assert.equal(plan.ok, false);
  assert.equal(plan.changed, false);
});

test('Scenario 8: Legacy count reconciliation repairs drifted counts safely without resetting existing relationships', () => {
  // User B had 2 real followers in Firestore while stored followersCount was 0,
  // and followed 1 creator while followingCount field did not exist yet.
  const rec = computeReconciledCounts({
    storedFollowersCount: 0,
    storedLifetimeUniqueFollowers: 0,
    storedFollowingCount: 0,
    hasFollowingCountField: false,
    hasReconciledFlag: false,
    actualFollowerUids: ['userA', 'userC', 'userA'], // duplicate guarded
    actualFollowingUids: ['userD'],
  });

  assert.equal(rec.needsReconcile, true);
  assert.equal(rec.followersCount, 2);
  assert.equal(rec.lifetimeUniqueFollowers, 2);
  assert.equal(rec.followingCount, 1);
  assert.equal(rec.witnessUid, 'userA');

  // Once reconciled and in sync, no further write is needed
  const after = computeReconciledCounts({
    storedFollowersCount: 2,
    storedLifetimeUniqueFollowers: 5,
    storedFollowingCount: 1,
    hasFollowingCountField: true,
    hasReconciledFlag: true,
    actualFollowerUids: ['userA', 'userC'],
    actualFollowingUids: ['userD'],
  });

  assert.equal(after.needsReconcile, false);
  assert.equal(after.lifetimeUniqueFollowers, 5);
});
