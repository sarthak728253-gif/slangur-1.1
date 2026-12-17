import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  accumulateUserPlanIntoSummary,
  buildFirestoreRestWrite,
  chunkWriteOpsIntoBatches,
  commitBatchWithConflictReplan,
  computeSafeCheckpointCursor,
  createEmptyMigrationSummary,
  FirestoreRestHttpError,
  formatMigrationSummaryReport,
  MigrationUserInput,
  MigrationWriteOp,
  planUserMigration,
  resolveAndValidateTargetConfig,
  retryWithBackoff,
  selectUidsForResume,
} from './phase3MigrationPlan';
import {
  MigrationStore,
  readCheckpoint,
  runMigrationJob,
  writeCheckpointAtomic,
} from '../../scripts/migratePhase3XpPrivacy';

test('planUserMigration makes zero writes for already compliant Phase 2 user', () => {
  const plan = planUserMigration({
    uid: 'u_ok',
    profileDoc: { uid: 'u_ok', username: 'maya.wav', avatarUrl: '', isPublic: true },
    xpProfileDoc: {
      uid: 'u_ok',
      username: 'maya.wav',
      avatarUrl: '',
      isPublic: true,
      xp: 350,
      followersCount: 14,
      lifetimeUniqueFollowers: 16,
      followingCount: 5,
    },
    xpStateDoc: {
      uid: 'u_ok',
      lastLoginRewardDate: '2026-12-17',
      lastCelebratedLevel: 3,
      countsReconciled: true,
      lastFollowTargetUid: '',
    },
    xpAwardLockDoc: { uid: 'u_ok', lastEventId: 'daily_login_u_ok_2026-12-17' },
  });

  assert.equal(plan.anomalies.length, 0);
  assert.equal(plan.writeOps.length, 0);
  assert.equal(plan.isInactive, false);
});

test('planUserMigration handles legacy active user non-destructively without overwriting XP or counts', () => {
  const plan = planUserMigration({
    uid: 'u_legacy',
    profileDoc: { uid: 'u_legacy', username: 'retro.slang', avatarUrl: 'https://x.com/a.png', isPublic: false },
    xpProfileDoc: {
      uid: 'u_legacy',
      username: 'retro.slang',
      avatarUrl: 'https://x.com/a.png',
      xp: 420,
      followersCount: 15,
      lifetimeUniqueFollowers: 18,
      followingCount: 4,
      lastLoginRewardDate: '2026-12-16',
      lastCelebratedLevel: 3,
      countsReconciled: true,
      lastEventId: 'publish_slg_legacy_1',
    },
    xpProfileUpdateTime: '2026-12-16T08:00:00.000Z',
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });

  assert.deepEqual(
    plan.writeOps.map((o) => o.opType),
    ['backfill_xp_profile_is_public', 'create_xp_state_meta', 'create_xp_award_lock']
  );

  const isPubOp = plan.writeOps[0];
  assert.equal(isPubOp.precondition, 'must_exist_add_missing_is_public');
  assert.equal(isPubOp.expectedUpdateTime, '2026-12-16T08:00:00.000Z');
  assert.equal(isPubOp.payload.isPublic, false);
  assert.equal('xp' in isPubOp.payload, false);
  assert.equal('followersCount' in isPubOp.payload, false);

  const xpStateOp = plan.writeOps[1];
  assert.equal(xpStateOp.precondition, 'must_not_exist');
  assert.equal(xpStateOp.payload.lastLoginRewardDate, '2026-12-16');
  assert.equal(xpStateOp.payload.lastCelebratedLevel, 3);
  assert.equal(xpStateOp.payload.countsReconciled, true);

  const lockOp = plan.writeOps[2];
  assert.equal(lockOp.precondition, 'must_not_exist');
  assert.equal(lockOp.payload.lastEventId, 'publish_slg_legacy_1');
});

test('planUserMigration includes inactive accounts missing xpProfiles and clamps anomalous celebrated levels', () => {
  const inactivePlan = planUserMigration({
    uid: 'u_dormant',
    profileDoc: { uid: 'u_dormant', username: 'dormant.acct', avatarUrl: '', isPublic: true },
    xpProfileDoc: null,
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });

  assert.equal(inactivePlan.isInactive, true);
  assert.deepEqual(
    inactivePlan.writeOps.map((o) => o.opType),
    ['create_xp_profile', 'create_xp_state_meta', 'create_xp_award_lock']
  );
  assert.equal(inactivePlan.writeOps[0].payload.xp, 0);
  assert.equal(inactivePlan.writeOps[0].payload.isPublic, true);

  const clampedPlan = planUserMigration({
    uid: 'u_clamped',
    profileDoc: { uid: 'u_clamped', username: 'early.beta', avatarUrl: '', isPublic: true },
    xpProfileDoc: {
      uid: 'u_clamped',
      username: 'early.beta',
      avatarUrl: '',
      xp: 120, // level 2
      followersCount: 1,
      lifetimeUniqueFollowers: 1,
      followingCount: 0,
      lastCelebratedLevel: 5, // out of range
    },
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });

  assert.ok(clampedPlan.anomalies.some((a) => a.type === 'out_of_range_celebrated_level'));
  const xpStateOp = clampedPlan.writeOps.find((o) => o.opType === 'create_xp_state_meta');
  assert.ok(xpStateOp);
  assert.equal(xpStateOp.payload.lastCelebratedLevel, 2);
});

test('planUserMigration reports mismatched isPublic and private fields without overwriting existing valid data', () => {
  const plan = planUserMigration({
    uid: 'u_drift',
    profileDoc: { uid: 'u_drift', username: 'toggled.user', avatarUrl: '', isPublic: false },
    xpProfileDoc: {
      uid: 'u_drift',
      username: 'toggled.user',
      avatarUrl: '',
      isPublic: true,
      xp: 920,
      followersCount: 8,
      lifetimeUniqueFollowers: 9,
      followingCount: 7,
      lastLoginRewardDate: '2026-12-10',
      lastCelebratedLevel: 2,
      countsReconciled: false,
    },
    xpStateDoc: {
      uid: 'u_drift',
      lastLoginRewardDate: '2026-12-17',
      lastCelebratedLevel: 4,
      countsReconciled: true,
      lastFollowTargetUid: '',
    },
    xpAwardLockDoc: { uid: 'u_drift', lastEventId: 'daily_login_u_drift_2026-12-17' },
  });

  assert.equal(plan.writeOps.length, 0);
  assert.ok(plan.anomalies.some((a) => a.type === 'mismatched_is_public'));
  assert.ok(plan.anomalies.some((a) => a.type === 'mismatched_private_fields'));
});

test('orphan xpProfile without profiles doc never defaults to public and fails closed for manual review', () => {
  const orphanPlan = planUserMigration({
    uid: 'u_orphan',
    profileDoc: null,
    xpProfileDoc: {
      uid: 'u_orphan',
      username: 'ghost.user',
      avatarUrl: '',
      xp: 120,
      followersCount: 2,
      lifetimeUniqueFollowers: 2,
      followingCount: 1,
    },
    xpStateDoc: null,
    xpAwardLockDoc: { uid: 'u_orphan', lastEventId: '' },
  });

  assert.ok(orphanPlan.anomalies.some((a) => a.type === 'missing_profile_doc'));
  assert.ok(orphanPlan.anomalies.some((a) => a.type === 'orphan_missing_is_public'));
  assert.equal(
    orphanPlan.writeOps.some((op) => op.opType === 'backfill_xp_profile_is_public'),
    false
  );

  // Even when profileDoc exists without a boolean isPublic, create/backfill fails closed to false
  const missingBoolPlan = planUserMigration({
    uid: 'u_missing_bool',
    profileDoc: { uid: 'u_missing_bool', username: 'no.flag', avatarUrl: '' },
    xpProfileDoc: null,
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });
  const createOp = missingBoolPlan.writeOps.find((op) => op.opType === 'create_xp_profile');
  assert.ok(createOp);
  assert.equal(createOp.payload.isPublic, false);
});

test('buildFirestoreRestWrite encodes exact updateTime precondition for isPublic backfill', () => {
  const restWrite = buildFirestoreRestWrite('projects/p1/databases/db1', {
    uid: 'u_ts',
    opType: 'backfill_xp_profile_is_public',
    collectionPath: 'xpProfiles',
    docId: 'u_ts',
    precondition: 'must_exist_add_missing_is_public',
    expectedUpdateTime: '2026-12-17T06:00:00.123456Z',
    payload: {
      isPublic: false,
      __serverTimestamps: ['updatedAt'],
    },
  });

  assert.deepEqual(restWrite.currentDocument, { updateTime: '2026-12-17T06:00:00.123456Z' });
  assert.deepEqual(restWrite.updateMask, { fieldPaths: ['isPublic'] });
  assert.deepEqual(restWrite.updateTransforms, [
    { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
  ]);
});

test('commitBatchWithConflictReplan skips already-created docs and avoids overwriting stale updateTime isPublic', async () => {
  const initialPlan = planUserMigration({
    uid: 'u_race',
    profileDoc: { uid: 'u_race', username: 'racer', avatarUrl: '', isPublic: true },
    xpProfileDoc: {
      uid: 'u_race',
      username: 'racer',
      avatarUrl: '',
      xp: 100,
      followersCount: 1,
      lifetimeUniqueFollowers: 1,
      followingCount: 1,
    },
    xpProfileUpdateTime: '2026-12-17T01:00:00Z',
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });

  let commitAttempts = 0;
  const committedBatches: MigrationWriteOp[][] = [];

  const outcome = await commitBatchWithConflictReplan({
    initialOps: initialPlan.writeOps,
    maxOpsPerCommit: 10,
    now: new Date('2026-12-17T07:00:00Z'),
    async commitBatch(ops) {
      commitAttempts += 1;
      if (commitAttempts === 1) {
        // Simulate user signing in concurrently: created xpState/meta AND set isPublic=false
        throw new FirestoreRestHttpError(
          412,
          'FAILED_PRECONDITION: updateTime mismatch',
          'https://firestore.googleapis.com/commit'
        );
      }
      committedBatches.push([...ops]);
    },
    async fetchUserBatch(uids): Promise<MigrationUserInput[]> {
      assert.deepEqual(uids, ['u_race']);
      return [
        {
          uid: 'u_race',
          profileDoc: { uid: 'u_race', username: 'racer', avatarUrl: '', isPublic: false },
          xpProfileDoc: {
            uid: 'u_race',
            username: 'racer',
            avatarUrl: '',
            isPublic: false,
            xp: 105,
            followersCount: 1,
            lifetimeUniqueFollowers: 1,
            followingCount: 1,
          },
          xpProfileUpdateTime: '2026-12-17T01:00:05Z',
          xpStateDoc: {
            uid: 'u_race',
            lastLoginRewardDate: '2026-12-17',
            lastCelebratedLevel: 2,
            countsReconciled: true,
            lastFollowTargetUid: '',
          },
          xpAwardLockDoc: null,
        },
      ];
    },
  });

  assert.equal(commitAttempts, 2);
  assert.equal(outcome.conflictReplans, 1);
  assert.equal(outcome.conflictSkippedOps, 2); // xpState/meta and isPublic backfill skipped!
  assert.equal(outcome.committedBatches, 1);
  assert.equal(outcome.committedWriteOps, 1);
  assert.deepEqual(
    committedBatches[0].map((o) => o.opType),
    ['create_xp_award_lock']
  );
});

test('resolveAndValidateTargetConfig rejects missing database configuration and requires --confirm-database', () => {
  const missingDb = resolveAndValidateTargetConfig({
    emulatorHost: null,
    apply: false,
    allowProduction: false,
    cliProjectId: 'resonant-compound-m6t0w',
    cliDatabaseId: null,
    confirmProject: null,
    confirmDatabase: null,
    appletProjectId: 'resonant-compound-m6t0w',
    appletDatabaseId: null,
  });
  assert.equal(missingDb.ok, false);
  if (!missingDb.ok) {
    assert.match(missingDb.error, /Explicit Firestore databaseId is required/);
  }

  const missingConfirmDb = resolveAndValidateTargetConfig({
    emulatorHost: null,
    apply: true,
    allowProduction: true,
    cliProjectId: null,
    cliDatabaseId: null,
    confirmProject: 'resonant-compound-m6t0w',
    confirmDatabase: '(default)',
    appletProjectId: 'resonant-compound-m6t0w',
    appletDatabaseId: 'ai-studio-slangur-5567a420-f131-47b2-bb9c-e0aac1ba6411',
  });
  assert.equal(missingConfirmDb.ok, false);
  if (!missingConfirmDb.ok) {
    assert.equal(missingConfirmDb.exitCode, 2);
    assert.match(missingConfirmDb.error, /--confirm-database/);
  }

  const valid = resolveAndValidateTargetConfig({
    emulatorHost: null,
    apply: true,
    allowProduction: true,
    cliProjectId: null,
    cliDatabaseId: null,
    confirmProject: 'resonant-compound-m6t0w',
    confirmDatabase: 'ai-studio-slangur-5567a420-f131-47b2-bb9c-e0aac1ba6411',
    appletProjectId: 'resonant-compound-m6t0w',
    appletDatabaseId: 'ai-studio-slangur-5567a420-f131-47b2-bb9c-e0aac1ba6411',
  });
  assert.equal(valid.ok, true);
});

test('retryWithBackoff retries transient 429/503 with bounded exponential jitter and stops on non-retryable 403', async () => {
  const delays: number[] = [];
  let transientCalls = 0;

  const result = await retryWithBackoff(
    async () => {
      transientCalls += 1;
      if (transientCalls === 1) {
        throw new FirestoreRestHttpError(429, 'RESOURCE_EXHAUSTED', 'https://example.com');
      }
      if (transientCalls === 2) {
        throw new FirestoreRestHttpError(503, 'UNAVAILABLE', 'https://example.com');
      }
      return 'ok';
    },
    {
      maxAttempts: 4,
      baseDelayMs: 100,
      maxDelayMs: 500,
      random: () => 0.5, // multiplier 0.75
      sleep: async (ms) => {
        delays.push(ms);
      },
    }
  );

  assert.equal(result, 'ok');
  assert.equal(transientCalls, 3);
  assert.deepEqual(delays, [75, 150]);

  let permCalls = 0;
  await assert.rejects(
    retryWithBackoff(
      async () => {
        permCalls += 1;
        throw new FirestoreRestHttpError(403, 'PERMISSION_DENIED', 'https://example.com');
      },
      {
        maxAttempts: 4,
        sleep: async () => {},
      }
    ),
    /PERMISSION_DENIED/
  );
  assert.equal(permCalls, 1);
});

test('writeCheckpointAtomic writes atomically without leaving temp files and readCheckpoint validates schema', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slangur-ckpt-test-'));
  const ckptPath = path.join(tmpDir, 'phase3-ckpt.json');
  const summary = createEmptyMigrationSummary();
  summary.totalUsersScanned = 5;

  try {
    writeCheckpointAtomic(ckptPath, {
      version: 1,
      datasetLabel: '[TEST]',
      lastProcessedUid: 'u_5',
      completedUserCount: 5,
      committedWriteOps: 7,
      committedBatches: 2,
      summary,
      updatedAt: '2026-12-17T07:00:00Z',
    });

    const files = fs.readdirSync(tmpDir);
    assert.deepEqual(files, ['phase3-ckpt.json']);

    const loaded = readCheckpoint(ckptPath);
    assert.ok(loaded);
    assert.equal(loaded.lastProcessedUid, 'u_5');
    assert.equal(loaded.committedWriteOps, 7);

    fs.writeFileSync(ckptPath, '{"version": 99}', 'utf8');
    assert.throws(() => readCheckpoint(ckptPath), /Invalid Phase 3 checkpoint/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('chunkWriteOpsIntoBatches and summary formatter handle batching and totals accurately', () => {
  const summary = createEmptyMigrationSummary();
  const p1 = planUserMigration({
    uid: 'u1',
    profileDoc: { uid: 'u1', username: 'one.user', avatarUrl: '', isPublic: true },
    xpProfileDoc: null,
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });
  accumulateUserPlanIntoSummary(summary, p1);
  const batches = chunkWriteOpsIntoBatches(p1.writeOps, 2);
  summary.totalPlannedBatches = batches.length;

  assert.equal(batches.length, 2);
  assert.equal(summary.totalPlannedWriteOps, 3);
  const report = formatMigrationSummaryReport({
    dryRun: true,
    datasetLabel: '[UNIT TEST]',
    batchUserSize: 100,
    maxOpsPerCommit: 2,
    summary,
    userPlans: [p1],
  });
  assert.match(report, /DRY-RUN \(no Firestore writes executed\)/);
  assert.match(report, /Total Write Ops \/ Batches\s+: 3 ops in 2 commit batch/);
});

test('commitBatchWithConflictReplan isolates persistently conflicting UID and commits unrelated users independently', async () => {
  const makeLegacyInput = (uid: string): MigrationUserInput => ({
    uid,
    profileDoc: { uid, username: `user_${uid}`, avatarUrl: '', isPublic: true },
    xpProfileDoc: {
      uid,
      username: `user_${uid}`,
      avatarUrl: '',
      xp: 50,
      followersCount: 1,
      lifetimeUniqueFollowers: 1,
      followingCount: 0,
    },
    xpProfileUpdateTime: '2026-12-17T01:00:00Z',
    xpStateDoc: null,
    xpAwardLockDoc: null,
  });

  const inputsByUid: Record<string, MigrationUserInput> = {
    u_a: makeLegacyInput('u_a'),
    u_hot: makeLegacyInput('u_hot'),
    u_z: makeLegacyInput('u_z'),
  };
  const initialOps = [
    ...planUserMigration(inputsByUid.u_a).writeOps,
    ...planUserMigration(inputsByUid.u_hot).writeOps,
    ...planUserMigration(inputsByUid.u_z).writeOps,
  ];

  const committedUids = new Set<string>();
  const outcome = await commitBatchWithConflictReplan({
    initialOps,
    maxOpsPerCommit: 20,
    maxConflictRounds: 3,
    now: new Date('2026-12-17T07:00:00Z'),
    async commitBatch(ops) {
      if (ops.some((op) => op.uid === 'u_hot')) {
        throw new FirestoreRestHttpError(
          400,
          'FAILED_PRECONDITION: simulated persistent hot-user contention',
          'https://firestore.googleapis.com/commit'
        );
      }
      for (const op of ops) {
        committedUids.add(op.uid);
      }
    },
    async fetchUserBatch(uids) {
      return uids.map((uid) => inputsByUid[uid]);
    },
  });

  // Unrelated users u_a and u_z committed independently despite u_hot failing every round
  assert.deepEqual(Array.from(committedUids).sort(), ['u_a', 'u_z']);
  assert.equal(outcome.committedBatches, 2);
  assert.equal(outcome.committedWriteOps, 6);
  assert.equal(outcome.unresolvedConflicts.length, 1);
  assert.equal(outcome.unresolvedConflicts[0].uid, 'u_hot');
  assert.equal(outcome.unresolvedConflicts[0].opsCount, 3);
  assert.equal(outcome.unresolvedOpsCount, 3);
});

test('runMigrationJob exits non-zero, pins lastProcessedUid before unresolved UID, and safely revisits on --resume', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slangur-resume-test-'));
  const ckptPath = path.join(tmpDir, 'phase3-ckpt.json');

  const docs: Record<string, MigrationUserInput> = {
    u_01: {
      uid: 'u_01',
      profileDoc: { uid: 'u_01', username: 'alpha_one', avatarUrl: '', isPublic: true },
      xpProfileDoc: { uid: 'u_01', username: 'alpha_one', avatarUrl: '', xp: 10, followersCount: 0, lifetimeUniqueFollowers: 0, followingCount: 0 },
      xpProfileUpdateTime: 't1',
      xpStateDoc: null,
      xpAwardLockDoc: null,
    },
    u_02: {
      uid: 'u_02',
      profileDoc: { uid: 'u_02', username: 'beta_two', avatarUrl: '', isPublic: false },
      xpProfileDoc: { uid: 'u_02', username: 'beta_two', avatarUrl: '', xp: 20, followersCount: 0, lifetimeUniqueFollowers: 0, followingCount: 0 },
      xpProfileUpdateTime: 't2',
      xpStateDoc: null,
      xpAwardLockDoc: null,
    },
    u_03: {
      uid: 'u_03',
      profileDoc: { uid: 'u_03', username: 'gamma_three', avatarUrl: '', isPublic: true },
      xpProfileDoc: { uid: 'u_03', username: 'gamma_three', avatarUrl: '', xp: 30, followersCount: 0, lifetimeUniqueFollowers: 0, followingCount: 0 },
      xpProfileUpdateTime: 't3',
      xpStateDoc: null,
      xpAwardLockDoc: null,
    },
    u_04: {
      uid: 'u_04',
      profileDoc: { uid: 'u_04', username: 'delta_four', avatarUrl: '', isPublic: true },
      xpProfileDoc: { uid: 'u_04', username: 'delta_four', avatarUrl: '', xp: 40, followersCount: 0, lifetimeUniqueFollowers: 0, followingCount: 0 },
      xpProfileUpdateTime: 't4',
      xpStateDoc: null,
      xpAwardLockDoc: null,
    },
  };

  let failU02 = true;
  const store: MigrationStore = {
    datasetLabel: '[UNIT MOCK STORE]',
    isProductionTarget: false,
    async listAllUserIds() {
      return Object.keys(docs).sort();
    },
    async fetchUserBatch(uids) {
      return uids.map((uid) => structuredClone(docs[uid]));
    },
    async commitBatch(ops) {
      if (failU02 && ops.some((op) => op.uid === 'u_02')) {
        throw new FirestoreRestHttpError(
          412,
          'FAILED_PRECONDITION: contention on u_02',
          'https://example.com/commit'
        );
      }
      for (const op of ops) {
        const target = docs[op.uid];
        if (op.opType === 'backfill_xp_profile_is_public' && target.xpProfileDoc) {
          target.xpProfileDoc.isPublic = op.payload.isPublic;
        } else if (op.opType === 'create_xp_state_meta') {
          target.xpStateDoc = { ...op.payload };
        } else if (op.opType === 'create_xp_award_lock') {
          target.xpAwardLockDoc = { ...op.payload };
        }
      }
    },
  };

  try {
    // Run 1: page size 2 -> Page 1 [u_01, u_02] has u_02 fail; Page 2 [u_03, u_04] succeeds
    const run1 = await runMigrationJob({
      store,
      dryRun: false,
      apply: true,
      checkpointPath: ckptPath,
      resume: false,
      batchSize: 2,
      maxOpsPerCommit: 10,
      verbose: true,
      now: new Date('2026-12-17T07:20:00Z'),
    });

    assert.equal(run1.exitCode, 1);
    assert.equal(run1.lastProcessedUid, 'u_01'); // Never advances past unresolved u_02!
    assert.deepEqual(run1.unresolvedUids, ['u_02']);
    assert.match(run1.reportText, /Unresolved Conflicts/);
    assert.match(run1.reportText, /\[u_02\]/);

    // u_01, u_03, u_04 were committed despite u_02 contention!
    assert.equal(docs.u_01.xpProfileDoc?.isPublic, true);
    assert.equal(docs.u_03.xpProfileDoc?.isPublic, true);
    assert.equal(docs.u_04.xpProfileDoc?.isPublic, true);
    assert.equal(docs.u_02.xpStateDoc, null);

    // Checkpoint persisted safe cursor u_01 and unresolvedUids=['u_02']
    const ckptAfterRun1 = readCheckpoint(ckptPath);
    assert.ok(ckptAfterRun1);
    assert.equal(ckptAfterRun1.lastProcessedUid, 'u_01');
    assert.deepEqual(ckptAfterRun1.unresolvedUids, ['u_02']);
    assert.deepEqual(selectUidsForResume(['u_01', 'u_02', 'u_03', 'u_04'], ckptAfterRun1), [
      'u_02',
      'u_03',
      'u_04',
    ]);

    // Run 2 (--resume): contention clears -> u_02 is revisited and migrated, u_03/u_04 are idempotent (0 writes)
    failU02 = false;
    const run2 = await runMigrationJob({
      store,
      dryRun: false,
      apply: true,
      checkpointPath: ckptPath,
      resume: true,
      batchSize: 2,
      maxOpsPerCommit: 10,
      verbose: true,
      now: new Date('2026-12-17T07:25:00Z'),
    });

    assert.equal(run2.exitCode, 0);
    assert.equal(run2.lastProcessedUid, 'u_04');
    assert.deepEqual(run2.unresolvedUids, []);
    assert.equal(docs.u_02.xpProfileDoc?.isPublic, false);
    assert.ok(docs.u_02.xpStateDoc);
    assert.ok(docs.u_02.xpAwardLockDoc);

    // Verify computeSafeCheckpointCursor handles first-UID unresolved without advancing past ''
    const pinnedAtStart = computeSafeCheckpointCursor({
      prevLastProcessedUid: '',
      pageUids: ['u_01', 'u_02'],
      existingUnresolvedUids: [],
      pageUnresolvedUids: ['u_01'],
    });
    assert.equal(pinnedAtStart.lastProcessedUid, '');
    assert.deepEqual(pinnedAtStart.unresolvedUids, ['u_01']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

