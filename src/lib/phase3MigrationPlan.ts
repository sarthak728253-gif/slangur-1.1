import {
  buildPrivateXpStateSeed,
  buildPublicXpProfileSeed,
  calculateLevelFromXp,
} from './xpLogic.ts';

export type MigrationWriteOpType =
  | 'create_xp_profile'
  | 'backfill_xp_profile_is_public'
  | 'create_xp_state_meta'
  | 'create_xp_award_lock';

export interface MigrationWriteOp {
  uid: string;
  opType: MigrationWriteOpType;
  collectionPath: string;
  docId: string;
  precondition: 'must_not_exist' | 'must_exist_add_missing_is_public';
  expectedUpdateTime?: string | null;
  payload: Record<string, unknown>;
}

export type MigrationAnomalyType =
  | 'missing_profile_doc'
  | 'missing_xp_profile_doc'
  | 'missing_xp_state_meta'
  | 'missing_xp_award_lock'
  | 'missing_is_public'
  | 'orphan_missing_is_public'
  | 'mismatched_is_public'
  | 'mismatched_private_fields'
  | 'mismatched_identity_fields'
  | 'out_of_range_celebrated_level';

export interface MigrationAnomaly {
  uid: string;
  type: MigrationAnomalyType;
  details: string;
}

export interface MigrationUserInput {
  uid: string;
  profileDoc: Record<string, unknown> | null;
  xpProfileDoc: Record<string, unknown> | null;
  xpProfileUpdateTime?: string | null;
  xpStateDoc: Record<string, unknown> | null;
  xpAwardLockDoc: Record<string, unknown> | null;
}

export interface MigrationUserPlan {
  uid: string;
  isInactive: boolean;
  anomalies: MigrationAnomaly[];
  writeOps: MigrationWriteOp[];
  preservedSnapshot: {
    xp: number;
    followersCount: number;
    lifetimeUniqueFollowers: number;
    followingCount: number;
  } | null;
}

export interface UnresolvedMigrationConflict {
  uid: string;
  opTypes: MigrationWriteOpType[];
  opsCount: number;
  reason: string;
}

export interface MigrationSummary {
  totalUsersScanned: number;
  inactiveUsers: number;
  alreadyCompliantUsers: number;
  usersNeedingWrites: number;
  missingProfileDocs: number;
  missingXpProfileDocs: number;
  missingXpStateMeta: number;
  missingXpAwardLocks: number;
  missingIsPublicOnXpProfile: number;
  orphanMissingIsPublic: number;
  mismatchedIsPublic: number;
  mismatchedPrivateFields: number;
  mismatchedIdentityFields: number;
  outOfRangeCelebratedLevels: number;
  plannedCreatesXpProfile: number;
  plannedBackfillsIsPublic: number;
  plannedCreatesXpStateMeta: number;
  plannedCreatesXpAwardLock: number;
  totalPlannedWriteOps: number;
  totalPlannedBatches: number;
  conflictReplans: number;
  conflictSkippedOps: number;
  unresolvedOps: number;
  unresolvedUids: string[];
  preservedLegacyXpTotal: number;
  preservedLegacyFollowersTotal: number;
  preservedLegacyFollowingTotal: number;
}

export interface Phase3CheckpointState {
  version: 1;
  datasetLabel: string;
  lastProcessedUid: string;
  unresolvedUids?: string[];
  completedUserCount: number;
  committedWriteOps: number;
  committedBatches: number;
  summary: MigrationSummary;
  updatedAt: string;
}

export function createEmptyMigrationSummary(): MigrationSummary {
  return {
    totalUsersScanned: 0,
    inactiveUsers: 0,
    alreadyCompliantUsers: 0,
    usersNeedingWrites: 0,
    missingProfileDocs: 0,
    missingXpProfileDocs: 0,
    missingXpStateMeta: 0,
    missingXpAwardLocks: 0,
    missingIsPublicOnXpProfile: 0,
    orphanMissingIsPublic: 0,
    mismatchedIsPublic: 0,
    mismatchedPrivateFields: 0,
    mismatchedIdentityFields: 0,
    outOfRangeCelebratedLevels: 0,
    plannedCreatesXpProfile: 0,
    plannedBackfillsIsPublic: 0,
    plannedCreatesXpStateMeta: 0,
    plannedCreatesXpAwardLock: 0,
    totalPlannedWriteOps: 0,
    totalPlannedBatches: 0,
    conflictReplans: 0,
    conflictSkippedOps: 0,
    unresolvedOps: 0,
    unresolvedUids: [],
    preservedLegacyXpTotal: 0,
    preservedLegacyFollowersTotal: 0,
    preservedLegacyFollowingTotal: 0,
  };
}

function asNonNegativeInt(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
}

function asValidUsername(val: unknown): string {
  if (typeof val === 'string' && val.trim().length >= 3) {
    return val.trim().slice(0, 24);
  }
  return 'member';
}

function asString(val: unknown): string {
  return typeof val === 'string' ? val : '';
}

export function planUserMigration(
  input: MigrationUserInput,
  now: Date = new Date()
): MigrationUserPlan {
  const { uid, profileDoc, xpProfileDoc, xpProfileUpdateTime, xpStateDoc, xpAwardLockDoc } = input;
  const anomalies: MigrationAnomaly[] = [];
  const writeOps: MigrationWriteOp[] = [];

  const profileIsPublic =
    profileDoc && typeof profileDoc.isPublic === 'boolean' ? profileDoc.isPublic : null;
  const xpIsPublic =
    xpProfileDoc && typeof xpProfileDoc.isPublic === 'boolean' ? xpProfileDoc.isPublic : null;

  const xpAmount = xpProfileDoc ? asNonNegativeInt(xpProfileDoc.xp) : 0;
  const followersCount = xpProfileDoc ? asNonNegativeInt(xpProfileDoc.followersCount) : 0;
  const lifetimeUniqueFollowers = xpProfileDoc
    ? asNonNegativeInt(xpProfileDoc.lifetimeUniqueFollowers)
    : 0;
  const followingCount = xpProfileDoc ? asNonNegativeInt(xpProfileDoc.followingCount) : 0;

  const isInactive = !xpProfileDoc || (xpAmount === 0 && followersCount === 0 && followingCount === 0);

  if (!profileDoc) {
    anomalies.push({
      uid,
      type: 'missing_profile_doc',
      details: 'xpProfiles document exists without matching /profiles/{uid} document.',
    });
  }

  if (!xpProfileDoc) {
    anomalies.push({
      uid,
      type: 'missing_xp_profile_doc',
      details: 'User has /profiles/{uid} but no /xpProfiles/{uid} document (inactive account).',
    });

    if (profileDoc) {
      // Fail closed (false) if profileDoc lacks a boolean isPublic preference
      const seed = buildPublicXpProfileSeed(
        uid,
        asValidUsername(profileDoc.username),
        asString(profileDoc.avatarUrl),
        now,
        profileIsPublic ?? false
      );
      writeOps.push({
        uid,
        opType: 'create_xp_profile',
        collectionPath: 'xpProfiles',
        docId: uid,
        precondition: 'must_not_exist',
        payload: {
          ...seed,
          __serverTimestamps: ['createdAt', 'updatedAt'],
        },
      });
    }
  } else {
    // 1. Check missing or mismatched isPublic; never default orphaned xpProfiles to public
    if (xpIsPublic === null) {
      if (!profileDoc) {
        anomalies.push({
          uid,
          type: 'orphan_missing_is_public',
          details: `Orphaned xpProfiles/${uid} lacks both /profiles/${uid} and isPublic; skipped automatic backfill (fail-closed, manual review required).`,
        });
      } else {
        // Fail closed (false) if profiles/{uid} itself has no valid boolean isPublic
        const resolvedIsPublic = profileIsPublic ?? false;
        anomalies.push({
          uid,
          type: 'missing_is_public',
          details:
            profileIsPublic !== null
              ? `xpProfiles/${uid} lacks isPublic; will backfill isPublic=${String(resolvedIsPublic)} from profiles/${uid}.`
              : `xpProfiles/${uid} and profiles/${uid} lack boolean isPublic; will backfill fail-closed isPublic=false.`,
        });
        writeOps.push({
          uid,
          opType: 'backfill_xp_profile_is_public',
          collectionPath: 'xpProfiles',
          docId: uid,
          precondition: 'must_exist_add_missing_is_public',
          expectedUpdateTime: xpProfileUpdateTime ?? null,
          payload: {
            isPublic: resolvedIsPublic,
            __serverTimestamps: ['updatedAt'],
          },
        });
      }
    } else if (profileIsPublic !== null && xpIsPublic !== profileIsPublic) {
      anomalies.push({
        uid,
        type: 'mismatched_is_public',
        details: `profiles/${uid}.isPublic=${String(profileIsPublic)} differs from xpProfiles/${uid}.isPublic=${String(xpIsPublic)} (reported only; preserved).`,
      });
    }

    // 2. Check identity field drift between profiles and xpProfiles (non-destructive report only)
    if (profileDoc) {
      const profName = asString(profileDoc.username);
      const xpName = asString(xpProfileDoc.username);
      const profAvatar = asString(profileDoc.avatarUrl);
      const xpAvatar = asString(xpProfileDoc.avatarUrl);
      if ((profName && xpName && profName !== xpName) || profAvatar !== xpAvatar) {
        anomalies.push({
          uid,
          type: 'mismatched_identity_fields',
          details: `Identity fields differ between profiles and xpProfiles (username: "${profName}" vs "${xpName}").`,
        });
      }
    }
  }

  // 3. Check missing or mismatched /profiles/{uid}/xpState/meta
  const derivedLevel = calculateLevelFromXp(xpAmount);
  const rawLegacyCelebrated = xpProfileDoc?.lastCelebratedLevel;
  let safeLegacyCelebrated = 1;
  if (typeof rawLegacyCelebrated === 'number' && Number.isFinite(rawLegacyCelebrated)) {
    const floored = Math.floor(rawLegacyCelebrated);
    if (floored < 1 || floored > derivedLevel) {
      anomalies.push({
        uid,
        type: 'out_of_range_celebrated_level',
        details: `Legacy lastCelebratedLevel=${floored} is outside [1, ${derivedLevel}]; xpState/meta seed clamps safely.`,
      });
    }
    safeLegacyCelebrated = Math.max(1, Math.min(derivedLevel, floored));
  }

  const legacyLoginDate = asString(xpProfileDoc?.lastLoginRewardDate);
  const legacyCountsReconciled = xpProfileDoc ? xpProfileDoc.countsReconciled === true : true;
  const legacyLastFollow = asString(xpProfileDoc?.lastFollowTargetUid);

  if (!xpStateDoc) {
    anomalies.push({
      uid,
      type: 'missing_xp_state_meta',
      details: `profiles/${uid}/xpState/meta is missing; will create non-destructively from legacy state.`,
    });

    if (profileDoc) {
      const stateSeed = buildPrivateXpStateSeed(uid, {
        lastLoginRewardDate: legacyLoginDate,
        lastCelebratedLevel: safeLegacyCelebrated,
        countsReconciled: xpProfileDoc ? legacyCountsReconciled : true,
      });
      writeOps.push({
        uid,
        opType: 'create_xp_state_meta',
        collectionPath: `profiles/${uid}/xpState`,
        docId: 'meta',
        precondition: 'must_not_exist',
        payload: {
          ...stateSeed,
          __serverTimestamps: ['createdAt', 'updatedAt'],
        },
      });
    }
  } else if (xpProfileDoc) {
    const diffs: string[] = [];
    const stateLoginDate = asString(xpStateDoc.lastLoginRewardDate);
    const stateCelebrated = asNonNegativeInt(xpStateDoc.lastCelebratedLevel);
    const stateReconciled = xpStateDoc.countsReconciled === true;
    const stateLastFollow = asString(xpStateDoc.lastFollowTargetUid);

    if (legacyLoginDate && stateLoginDate !== legacyLoginDate) {
      diffs.push(`lastLoginRewardDate(legacy="${legacyLoginDate}", state="${stateLoginDate}")`);
    }
    if (typeof rawLegacyCelebrated === 'number' && stateCelebrated !== safeLegacyCelebrated) {
      diffs.push(`lastCelebratedLevel(legacy=${safeLegacyCelebrated}, state=${stateCelebrated})`);
    }
    if ('countsReconciled' in xpProfileDoc && stateReconciled !== legacyCountsReconciled) {
      diffs.push(`countsReconciled(legacy=${String(legacyCountsReconciled)}, state=${String(stateReconciled)})`);
    }
    if (legacyLastFollow && stateLastFollow !== legacyLastFollow) {
      diffs.push(`lastFollowTargetUid(legacy="${legacyLastFollow}", state="${stateLastFollow}")`);
    }

    if (diffs.length > 0) {
      anomalies.push({
        uid,
        type: 'mismatched_private_fields',
        details: `Dual-write private field divergence (expected if active post-Phase-2, preserved): ${diffs.join('; ')}`,
      });
    }
  }

  // 4. Check missing /xpAwardLocks/{uid}
  if (!xpAwardLockDoc) {
    anomalies.push({
      uid,
      type: 'missing_xp_award_lock',
      details: `xpAwardLocks/${uid} is missing; will create non-destructively.`,
    });

    const seedLastEventId = asString(xpProfileDoc?.lastEventId);
    writeOps.push({
      uid,
      opType: 'create_xp_award_lock',
      collectionPath: 'xpAwardLocks',
      docId: uid,
      precondition: 'must_not_exist',
      payload: {
        uid,
        lastEventId: seedLastEventId,
        __serverTimestamps: ['updatedAt'],
      },
    });
  }

  return {
    uid,
    isInactive,
    anomalies,
    writeOps,
    preservedSnapshot: xpProfileDoc
      ? {
          xp: xpAmount,
          followersCount,
          lifetimeUniqueFollowers,
          followingCount,
        }
      : null,
  };
}

export function chunkWriteOpsIntoBatches(
  ops: readonly MigrationWriteOp[],
  maxOpsPerBatch = 400
): MigrationWriteOp[][] {
  const safeMax = Math.max(1, Math.min(450, Math.floor(maxOpsPerBatch)));
  const batches: MigrationWriteOp[][] = [];
  for (let i = 0; i < ops.length; i += safeMax) {
    batches.push(ops.slice(i, i + safeMax));
  }
  return batches;
}

export function accumulateUserPlanIntoSummary(
  summary: MigrationSummary,
  plan: MigrationUserPlan
): void {
  summary.totalUsersScanned += 1;
  if (plan.isInactive) summary.inactiveUsers += 1;
  if (plan.writeOps.length === 0 && plan.anomalies.length === 0) {
    summary.alreadyCompliantUsers += 1;
  }
  if (plan.writeOps.length > 0) {
    summary.usersNeedingWrites += 1;
  }

  if (plan.preservedSnapshot) {
    summary.preservedLegacyXpTotal += plan.preservedSnapshot.xp;
    summary.preservedLegacyFollowersTotal += plan.preservedSnapshot.followersCount;
    summary.preservedLegacyFollowingTotal += plan.preservedSnapshot.followingCount;
  }

  for (const anomaly of plan.anomalies) {
    switch (anomaly.type) {
      case 'missing_profile_doc':
        summary.missingProfileDocs += 1;
        break;
      case 'missing_xp_profile_doc':
        summary.missingXpProfileDocs += 1;
        break;
      case 'missing_xp_state_meta':
        summary.missingXpStateMeta += 1;
        break;
      case 'missing_xp_award_lock':
        summary.missingXpAwardLocks += 1;
        break;
      case 'missing_is_public':
        summary.missingIsPublicOnXpProfile += 1;
        break;
      case 'orphan_missing_is_public':
        summary.orphanMissingIsPublic += 1;
        break;
      case 'mismatched_is_public':
        summary.mismatchedIsPublic += 1;
        break;
      case 'mismatched_private_fields':
        summary.mismatchedPrivateFields += 1;
        break;
      case 'mismatched_identity_fields':
        summary.mismatchedIdentityFields += 1;
        break;
      case 'out_of_range_celebrated_level':
        summary.outOfRangeCelebratedLevels += 1;
        break;
    }
  }

  for (const op of plan.writeOps) {
    summary.totalPlannedWriteOps += 1;
    switch (op.opType) {
      case 'create_xp_profile':
        summary.plannedCreatesXpProfile += 1;
        break;
      case 'backfill_xp_profile_is_public':
        summary.plannedBackfillsIsPublic += 1;
        break;
      case 'create_xp_state_meta':
        summary.plannedCreatesXpStateMeta += 1;
        break;
      case 'create_xp_award_lock':
        summary.plannedCreatesXpAwardLock += 1;
        break;
    }
  }
}

export interface LiveTargetValidationInput {
  emulatorHost: string | null;
  apply: boolean;
  allowProduction: boolean;
  cliProjectId: string | null;
  cliDatabaseId: string | null;
  confirmProject: string | null;
  confirmDatabase: string | null;
  appletProjectId: string | null;
  appletDatabaseId: string | null;
}

export type LiveTargetValidationResult =
  | { ok: true; projectId: string; databaseId: string; isProductionTarget: boolean }
  | { ok: false; exitCode: number; error: string };

export function resolveAndValidateTargetConfig(
  input: LiveTargetValidationInput
): LiveTargetValidationResult {
  if (input.emulatorHost) {
    const projectId = input.cliProjectId || input.appletProjectId || 'demo-slangur-emulator';
    const databaseId = input.cliDatabaseId || input.appletDatabaseId || '(default)';
    return {
      ok: true,
      projectId,
      databaseId,
      isProductionTarget: false,
    };
  }

  const projectId = (input.cliProjectId || input.appletProjectId || '').trim();
  const databaseId = (input.cliDatabaseId || input.appletDatabaseId || '').trim();

  if (!projectId || projectId === 'remixed-project-id') {
    return {
      ok: false,
      exitCode: 1,
      error: '[ERROR] Valid Firebase projectId is required (from firebase-applet-config.json or --project).',
    };
  }

  if (!databaseId) {
    return {
      ok: false,
      exitCode: 1,
      error:
        '[ERROR] Explicit Firestore databaseId is required (from firebase-applet-config.json firestoreDatabaseId or --database). Refusing to fall back silently to "(default)".',
    };
  }

  if (input.apply) {
    if (!input.allowProduction || input.confirmProject !== projectId || input.confirmDatabase !== databaseId) {
      return {
        ok: false,
        exitCode: 2,
        error: `[SAFE STOP] Live --apply requires --allow-production, --confirm-project ${projectId}, and --confirm-database ${databaseId}.`,
      };
    }
  }

  return {
    ok: true,
    projectId,
    databaseId,
    isProductionTarget: true,
  };
}

export class FirestoreRestHttpError extends Error {
  status: number;
  body: string;
  url: string;

  constructor(status: number, body: string, url: string) {
    super(`Firestore REST error (${status}) at ${url}: ${body}`);
    this.name = 'FirestoreRestHttpError';
    this.status = status;
    this.body = body;
    this.url = url;
  }
}

export function isRetryableRestError(err: unknown): boolean {
  if (err instanceof FirestoreRestHttpError) {
    if (err.status === 429 || err.status === 502 || err.status === 503 || err.status === 504) {
      return true;
    }
    const upper = err.body.toUpperCase();
    return (
      upper.includes('RESOURCE_EXHAUSTED') ||
      upper.includes('UNAVAILABLE') ||
      upper.includes('DEADLINE_EXCEEDED') ||
      upper.includes('ABORTED')
    );
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EAI_AGAIN' ||
    /fetch failed|network|timeout|ECONNRESET|ETIMEDOUT|429|503|UNAVAILABLE|ABORTED/i.test(msg)
  );
}

export function isPreconditionConflictError(err: unknown): boolean {
  if (err instanceof FirestoreRestHttpError) {
    if (err.status === 409 || err.status === 412) return true;
    const upper = err.body.toUpperCase();
    return (
      upper.includes('ALREADY_EXISTS') ||
      upper.includes('FAILED_PRECONDITION') ||
      upper.includes('ABORTED')
    );
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /ALREADY_EXISTS|FAILED_PRECONDITION/i.test(msg);
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  opts?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    shouldRetry?: (err: unknown) => boolean;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
  }
): Promise<T> {
  const maxAttempts = Math.max(1, opts?.maxAttempts ?? 4);
  const baseDelayMs = Math.max(1, opts?.baseDelayMs ?? 200);
  const maxDelayMs = Math.max(baseDelayMs, opts?.maxDelayMs ?? 4000);
  const shouldRetry = opts?.shouldRetry ?? isRetryableRestError;
  const sleep =
    opts?.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = opts?.random ?? Math.random;

  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxAttempts - 1 || !shouldRetry(err)) {
        throw err;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const jitterMs = Math.max(1, Math.round(exp * (0.5 + random() * 0.5)));
      await sleep(jitterMs);
    }
  }
  throw lastErr;
}

export function encodeFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, inner] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = encodeFirestoreValue(inner);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function buildFirestoreRestWrite(
  dbPath: string,
  op: MigrationWriteOp
): Record<string, unknown> {
  const docName = `${dbPath}/documents/${op.collectionPath}/${op.docId}`;
  const tsFields = Array.isArray(op.payload.__serverTimestamps)
    ? (op.payload.__serverTimestamps as string[])
    : [];
  const fields: Record<string, Record<string, unknown>> = {};
  for (const [k, v] of Object.entries(op.payload)) {
    if (k === '__serverTimestamps') continue;
    fields[k] = encodeFirestoreValue(v);
  }

  const fieldTransforms = tsFields.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME',
  }));

  if (op.precondition === 'must_not_exist') {
    return {
      currentDocument: { exists: false },
      update: { name: docName, fields },
      ...(fieldTransforms.length > 0 ? { updateTransforms: fieldTransforms } : {}),
    };
  }

  const currentDocument = op.expectedUpdateTime
    ? { updateTime: op.expectedUpdateTime }
    : { exists: true };

  return {
    currentDocument,
    updateMask: {
      fieldPaths: Object.keys(fields),
    },
    update: { name: docName, fields },
    ...(fieldTransforms.length > 0 ? { updateTransforms: fieldTransforms } : {}),
  };
}

export function computeSafeCheckpointCursor(input: {
  prevLastProcessedUid: string;
  pageUids: readonly string[];
  existingUnresolvedUids: readonly string[];
  pageUnresolvedUids: readonly string[];
}): { lastProcessedUid: string; unresolvedUids: string[] } {
  const pageUnresolvedSet = new Set(input.pageUnresolvedUids);
  const resolvedOnPage = new Set(input.pageUids.filter((u) => !pageUnresolvedSet.has(u)));

  const unresolvedUids = Array.from(
    new Set([
      ...input.existingUnresolvedUids.filter((u) => !resolvedOnPage.has(u)),
      ...input.pageUnresolvedUids,
    ])
  ).sort();

  const minUnresolvedUid = unresolvedUids.length > 0 ? unresolvedUids[0] : null;
  const safePageUids = minUnresolvedUid
    ? input.pageUids.filter((u) => u < minUnresolvedUid)
    : input.pageUids;
  const highestSafeOnPage =
    safePageUids.length > 0 ? safePageUids[safePageUids.length - 1] : null;

  let nextLastProcessedUid = input.prevLastProcessedUid;
  if (
    highestSafeOnPage &&
    (!nextLastProcessedUid || highestSafeOnPage > nextLastProcessedUid) &&
    (!minUnresolvedUid || highestSafeOnPage < minUnresolvedUid)
  ) {
    nextLastProcessedUid = highestSafeOnPage;
  }

  return {
    lastProcessedUid: nextLastProcessedUid,
    unresolvedUids,
  };
}

export function selectUidsForResume(
  allSortedUids: readonly string[],
  checkpoint: Phase3CheckpointState | null
): string[] {
  if (!checkpoint) return [...allSortedUids];
  const cursor = checkpoint.lastProcessedUid;
  const unresolvedSet = new Set(checkpoint.unresolvedUids ?? []);
  return allSortedUids.filter((u) => !cursor || u > cursor || unresolvedSet.has(u));
}

export async function commitBatchWithConflictReplan(opts: {
  initialOps: readonly MigrationWriteOp[];
  maxOpsPerCommit: number;
  now: Date;
  commitBatch: (ops: readonly MigrationWriteOp[]) => Promise<void>;
  fetchUserBatch: (uids: readonly string[]) => Promise<MigrationUserInput[]>;
  maxConflictRounds?: number;
}): Promise<{
  committedBatches: number;
  committedWriteOps: number;
  conflictReplans: number;
  conflictSkippedOps: number;
  unresolvedConflicts: UnresolvedMigrationConflict[];
  unresolvedOpsCount: number;
}> {
  const maxConflictRounds = Math.max(1, opts.maxConflictRounds ?? 3);
  const queue: Array<{ ops: MigrationWriteOp[]; round: number }> = chunkWriteOpsIntoBatches(
    opts.initialOps,
    opts.maxOpsPerCommit
  ).map((ops) => ({ ops, round: 0 }));

  let committedBatches = 0;
  let committedWriteOps = 0;
  let conflictReplans = 0;
  let conflictSkippedOps = 0;
  let unresolvedOpsCount = 0;
  const unresolvedByUid = new Map<
    string,
    { opTypes: Set<MigrationWriteOpType>; opsCount: number; reason: string }
  >();

  const recordUnresolved = (ops: readonly MigrationWriteOp[], reason: string) => {
    for (const op of ops) {
      const existing = unresolvedByUid.get(op.uid) ?? {
        opTypes: new Set<MigrationWriteOpType>(),
        opsCount: 0,
        reason,
      };
      existing.opTypes.add(op.opType);
      existing.opsCount += 1;
      existing.reason = reason;
      unresolvedByUid.set(op.uid, existing);
    }
    unresolvedOpsCount += ops.length;
    conflictSkippedOps += ops.length;
  };

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.ops.length === 0) continue;

    try {
      await opts.commitBatch(current.ops);
      committedBatches += 1;
      committedWriteOps += current.ops.length;
    } catch (err) {
      if (!isPreconditionConflictError(err)) {
        throw err;
      }

      const reason = err instanceof Error ? err.message : String(err);
      const affectedUids = Array.from(new Set(current.ops.map((op) => op.uid))).sort();

      // Only terminate into unresolved when an isolated single-UID batch exhausts maxConflictRounds
      if (affectedUids.length === 1 && current.round >= maxConflictRounds) {
        recordUnresolved(current.ops, reason);
        continue;
      }

      conflictReplans += 1;
      const freshInputs = await opts.fetchUserBatch(affectedUids);
      const freshByUid = new Map<string, MigrationUserInput>(
        freshInputs.map((item) => [item.uid, item])
      );

      // Preserve only opTypes originally queued for each UID that are still needed per fresh state
      const allowedTypesByUid = new Map<string, Set<MigrationWriteOpType>>();
      for (const op of current.ops) {
        const set = allowedTypesByUid.get(op.uid) ?? new Set<MigrationWriteOpType>();
        set.add(op.opType);
        allowedTypesByUid.set(op.uid, set);
      }

      const replannedOpsByUid = new Map<string, MigrationWriteOp[]>();
      const replannedOpsFlat: MigrationWriteOp[] = [];
      for (const uid of affectedUids) {
        const freshInput = freshByUid.get(uid);
        if (!freshInput) {
          const missingOps = current.ops.filter((op) => op.uid === uid);
          recordUnresolved(
            missingOps,
            `User documents could not be reloaded during conflict replan (${reason}).`
          );
          continue;
        }
        const allowedTypes = allowedTypesByUid.get(uid);
        const freshPlan = planUserMigration(freshInput, opts.now);
        const matchingOps = freshPlan.writeOps.filter((op) => allowedTypes?.has(op.opType));
        const droppedCount = (allowedTypes?.size ?? 0) - matchingOps.length;
        if (droppedCount > 0) {
          conflictSkippedOps += droppedCount;
        }
        if (matchingOps.length > 0) {
          replannedOpsByUid.set(uid, matchingOps);
          replannedOpsFlat.push(...matchingOps);
        }
      }

      if (replannedOpsFlat.length > 0) {
        // Isolate mixed-user batches per UID after repeat contention (or at round cap) so one hot UID never blocks others
        const shouldIsolateByUid =
          affectedUids.length > 1 &&
          (current.round >= 1 || current.round + 1 >= maxConflictRounds);

        if (shouldIsolateByUid) {
          const nextSingleUidRound = Math.min(current.round + 1, maxConflictRounds);
          const uidsToEnqueue = Array.from(replannedOpsByUid.keys()).sort();
          for (let uIdx = uidsToEnqueue.length - 1; uIdx >= 0; uIdx -= 1) {
            const uidOps = replannedOpsByUid.get(uidsToEnqueue[uIdx])!;
            const perUidChunks = chunkWriteOpsIntoBatches(uidOps, opts.maxOpsPerCommit);
            for (let cIdx = perUidChunks.length - 1; cIdx >= 0; cIdx -= 1) {
              queue.unshift({ ops: perUidChunks[cIdx], round: nextSingleUidRound });
            }
          }
        } else {
          const rechunked = chunkWriteOpsIntoBatches(replannedOpsFlat, opts.maxOpsPerCommit);
          for (let i = rechunked.length - 1; i >= 0; i -= 1) {
            queue.unshift({ ops: rechunked[i], round: current.round + 1 });
          }
        }
      }
    }
  }

  const unresolvedConflicts: UnresolvedMigrationConflict[] = Array.from(unresolvedByUid.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([uid, info]) => ({
      uid,
      opTypes: Array.from(info.opTypes),
      opsCount: info.opsCount,
      reason: info.reason,
    }));

  return {
    committedBatches,
    committedWriteOps,
    conflictReplans,
    conflictSkippedOps,
    unresolvedConflicts,
    unresolvedOpsCount,
  };
}

export function formatMigrationSummaryReport(input: {
  dryRun: boolean;
  datasetLabel: string;
  batchUserSize: number;
  maxOpsPerCommit: number;
  resumedFromUid?: string | null;
  summary: MigrationSummary;
  userPlans: readonly MigrationUserPlan[];
  unresolvedConflicts?: readonly UnresolvedMigrationConflict[];
  verbose?: boolean;
}): string {
  const { summary, dryRun, datasetLabel, batchUserSize, maxOpsPerCommit, resumedFromUid } = input;
  const unresolvedList = input.unresolvedConflicts ?? [];
  const lines: string[] = [
    '============================================================',
    '  SLANGUR PHASE 3 XP PRIVACY SEPARATION — MIGRATION SUMMARY ',
    '============================================================',
    `Mode               : ${dryRun ? 'DRY-RUN (no Firestore writes executed)' : 'APPLY (live additive backfill)'}`,
    `Dataset / Target   : ${datasetLabel}`,
    `User Page Size     : ${batchUserSize} | Max Ops/Commit: ${maxOpsPerCommit}`,
    `Resumed After UID  : ${resumedFromUid ? resumedFromUid : '(fresh start)'}`,
    '------------------------------------------------------------',
    `Total Users Scanned            : ${summary.totalUsersScanned}`,
    `  Inactive Accounts (0 XP/new) : ${summary.inactiveUsers}`,
    `  Already Fully Compliant      : ${summary.alreadyCompliantUsers}`,
    `  Users Requiring Backfill     : ${summary.usersNeedingWrites}`,
    '------------------------------------------------------------',
    'Findings & Drift Report:',
    `  Missing xpState/meta         : ${summary.missingXpStateMeta}`,
    `  Missing xpAwardLocks         : ${summary.missingXpAwardLocks}`,
    `  Missing isPublic (xpProfile) : ${summary.missingIsPublicOnXpProfile}`,
    `  Orphan Missing isPublic      : ${summary.orphanMissingIsPublic}`,
    `  Missing xpProfiles (inactive): ${summary.missingXpProfileDocs}`,
    `  Missing profiles (orphan)    : ${summary.missingProfileDocs}`,
    `  Mismatched isPublic          : ${summary.mismatchedIsPublic}`,
    `  Mismatched Private Fields    : ${summary.mismatchedPrivateFields}`,
    `  Mismatched Identity Fields   : ${summary.mismatchedIdentityFields}`,
    `  Out-of-Range Celebrated Lvl  : ${summary.outOfRangeCelebratedLevels}`,
    '------------------------------------------------------------',
    'Planned Non-Destructive Additive Operations:',
    `  create xpProfiles            : ${summary.plannedCreatesXpProfile}`,
    `  backfill xpProfiles.isPublic : ${summary.plannedBackfillsIsPublic}`,
    `  create profiles/*/xpState    : ${summary.plannedCreatesXpStateMeta}`,
    `  create xpAwardLocks          : ${summary.plannedCreatesXpAwardLock}`,
    `  Total Write Ops / Batches    : ${summary.totalPlannedWriteOps} ops in ${summary.totalPlannedBatches} commit batch(es)`,
    ...(summary.conflictReplans > 0 || summary.conflictSkippedOps > 0 || summary.unresolvedOps > 0
      ? [
          `  Conflict Replans / Skipped   : ${summary.conflictReplans} replan(s), ${summary.conflictSkippedOps} op(s) skipped`,
          `  Unresolved Ops / UIDs        : ${summary.unresolvedOps} op(s) across ${summary.unresolvedUids.length} UID(s)`,
        ]
      : []),
    '------------------------------------------------------------',
    'Preserved Existing Data Totals (Untouched):',
    `  Total XP Preserved           : ${summary.preservedLegacyXpTotal}`,
    `  Total Followers Preserved    : ${summary.preservedLegacyFollowersTotal}`,
    `  Total Following Preserved    : ${summary.preservedLegacyFollowingTotal}`,
    `  xpEvents / Legacy Fields     : 100% preserved (zero deletes/overwrites)`,
  ];

  if (unresolvedList.length > 0) {
    lines.push('------------------------------------------------------------');
    lines.push('Unresolved Conflicts (Migration Incomplete — Safe to --resume):');
    for (const conflict of unresolvedList) {
      lines.push(
        `  - [${conflict.uid}] ops=${conflict.opsCount} (${conflict.opTypes.join(', ')}) :: ${conflict.reason}`
      );
    }
  }

  const flagged = input.userPlans.filter((p) => p.anomalies.length > 0 || p.writeOps.length > 0);
  if (flagged.length > 0) {
    lines.push('------------------------------------------------------------');
    lines.push('Per-User Inspection Details:');
    const displayList = input.verbose ? flagged : flagged.slice(0, 50);
    for (const plan of displayList) {
      const anomalyText = plan.anomalies.map((a) => `${a.type}: ${a.details}`).join(' | ');
      const opText = plan.writeOps.map((o) => `${o.opType}(${o.collectionPath}/${o.docId})`).join(', ');
      lines.push(`  - [${plan.uid}]${plan.isInactive ? ' (inactive)' : ''}`);
      if (anomalyText) lines.push(`      Findings : ${anomalyText}`);
      if (opText) lines.push(`      Planned  : ${opText}`);
    }
    if (!input.verbose && flagged.length > 50) {
      lines.push(`  ... (${flagged.length - 50} more users omitted; pass --verbose for full list)`);
    }
  }

  lines.push('============================================================');
  return lines.join('\n');
}
