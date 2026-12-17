#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  accumulateUserPlanIntoSummary,
  buildFirestoreRestWrite,
  commitBatchWithConflictReplan,
  computeSafeCheckpointCursor,
  createEmptyMigrationSummary,
  FirestoreRestHttpError,
  formatMigrationSummaryReport,
  MigrationSummary,
  MigrationUserInput,
  MigrationUserPlan,
  MigrationWriteOp,
  Phase3CheckpointState,
  planUserMigration,
  resolveAndValidateTargetConfig,
  retryWithBackoff,
  selectUidsForResume,
  UnresolvedMigrationConflict,
} from '../src/lib/phase3MigrationPlan.ts';

interface CliOptions {
  dryRun: boolean;
  apply: boolean;
  fixturePath: string | null;
  checkpointPath: string | null;
  resume: boolean;
  batchSize: number;
  maxOpsPerCommit: number;
  verbose: boolean;
  json: boolean;
  readLive: boolean;
  allowProduction: boolean;
  confirmProject: string | null;
  confirmDatabase: string | null;
  projectId: string | null;
  databaseId: string | null;
}

interface FixtureDataset {
  datasetName?: string;
  profiles?: Record<string, Record<string, unknown>>;
  xpProfiles?: Record<string, Record<string, unknown>>;
  xpStateMeta?: Record<string, Record<string, unknown>>;
  xpAwardLocks?: Record<string, Record<string, unknown>>;
}

export interface MigrationStore {
  datasetLabel: string;
  isProductionTarget: boolean;
  listAllUserIds(): Promise<string[]>;
  fetchUserBatch(uids: readonly string[]): Promise<MigrationUserInput[]>;
  commitBatch(ops: readonly MigrationWriteOp[]): Promise<void>;
}

export interface MigrationRunResult {
  exitCode: number;
  reportText: string;
  summary: MigrationSummary;
  userPlans: MigrationUserPlan[];
  unresolvedConflicts: UnresolvedMigrationConflict[];
  lastProcessedUid: string;
  unresolvedUids: string[];
  resumedFromUid: string | null;
}

function parseCliArgs(argv: readonly string[]): CliOptions {
  let dryRun = true;
  let apply = false;
  let fixturePath: string | null = null;
  let checkpointPath: string | null = null;
  let resume = false;
  let batchSize = 100;
  let maxOpsPerCommit = 400;
  let verbose = false;
  let json = false;
  let readLive = false;
  let allowProduction = false;
  let confirmProject: string | null = null;
  let confirmDatabase: string | null = null;
  let projectId: string | null = null;
  let databaseId: string | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
      apply = false;
    } else if (arg === '--apply') {
      apply = true;
      dryRun = false;
    } else if (arg === '--fixture' && argv[i + 1]) {
      fixturePath = argv[++i];
    } else if (arg === '--checkpoint' && argv[i + 1]) {
      checkpointPath = argv[++i];
    } else if (arg === '--resume') {
      resume = true;
    } else if (arg === '--batch-size' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 500) {
        batchSize = Math.floor(parsed);
      }
    } else if (arg === '--max-ops' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 450) {
        maxOpsPerCommit = Math.floor(parsed);
      }
    } else if (arg === '--verbose') {
      verbose = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--read-live') {
      readLive = true;
    } else if (arg === '--allow-production') {
      allowProduction = true;
    } else if (arg === '--confirm-project' && argv[i + 1]) {
      confirmProject = argv[++i];
    } else if (arg === '--confirm-database' && argv[i + 1]) {
      confirmDatabase = argv[++i];
    } else if (arg === '--project' && argv[i + 1]) {
      projectId = argv[++i];
    } else if (arg === '--database' && argv[i + 1]) {
      databaseId = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    }
  }

  return {
    dryRun: dryRun || !apply,
    apply: apply && !dryRun,
    fixturePath,
    checkpointPath,
    resume,
    batchSize,
    maxOpsPerCommit,
    verbose,
    json,
    readLive,
    allowProduction,
    confirmProject,
    confirmDatabase,
    projectId,
    databaseId,
  };
}

function printUsage(): void {
  console.log(`
Slangur Phase 3 XP Privacy Separation Migration (Non-Destructive)

Usage:
  npx tsx scripts/migratePhase3XpPrivacy.ts [options]

Options:
  --dry-run                  Default mode. Audits all users and reports planned ops with ZERO writes.
  --apply                    Execute additive writes (disabled unless explicitly provided).
  --fixture <path>           Run against a local JSON test dataset fixture (offline, safe).
  --batch-size <n>           Users processed per page (1..500, default 100).
  --max-ops <n>              Max write operations per commit batch (1..450, default 400).
  --checkpoint <path>        Checkpoint JSON path for resumable execution (written atomically).
  --resume                   Resume from lastProcessedUid in --checkpoint file.
  --verbose                  Show all flagged user details instead of capping at 50.
  --json                     Also emit structured JSON report at the end.
  --read-live                Explicitly opt in to read-only dry-run against configured Firestore.
  --allow-production         Explicit safety gate required before --apply on non-emulator targets.
  --confirm-project <id>     Must match target projectId when running --apply on non-emulator targets.
  --confirm-database <id>    Must match target databaseId when running --apply on non-emulator targets.
`);
}

function decodeFirestoreValue(v: Record<string, unknown>): unknown {
  if ('stringValue' in v) return String(v.stringValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: Record<string, unknown>[] })?.values ?? [];
    return arr.map(decodeFirestoreValue);
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, Record<string, unknown>> })?.fields ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(val);
    }
    return out;
  }
  return null;
}

function decodeFirestoreDocument(docJson: {
  name?: string;
  fields?: Record<string, Record<string, unknown>>;
}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!docJson.fields) return out;
  for (const [k, val] of Object.entries(docJson.fields)) {
    out[k] = decodeFirestoreValue(val);
  }
  return out;
}

function createFixtureStore(resolvedPath: string): MigrationStore {
  const raw = fs.readFileSync(resolvedPath, 'utf8');
  const parsed = JSON.parse(raw) as FixtureDataset;
  const profiles = parsed.profiles ?? {};
  const xpProfiles = parsed.xpProfiles ?? {};
  const xpStateMeta = parsed.xpStateMeta ?? {};
  const xpAwardLocks = parsed.xpAwardLocks ?? {};

  return {
    datasetLabel: `[LOCAL TEST FIXTURE] ${parsed.datasetName ?? path.basename(resolvedPath)}`,
    isProductionTarget: false,
    async listAllUserIds(): Promise<string[]> {
      const uids = new Set<string>([
        ...Object.keys(profiles),
        ...Object.keys(xpProfiles),
      ]);
      return Array.from(uids).sort();
    },
    async fetchUserBatch(uids: readonly string[]): Promise<MigrationUserInput[]> {
      return uids.map((uid) => ({
        uid,
        profileDoc: profiles[uid] ?? null,
        xpProfileDoc: xpProfiles[uid] ?? null,
        xpStateDoc: xpStateMeta[uid] ?? null,
        xpAwardLockDoc: xpAwardLocks[uid] ?? null,
      }));
    },
    async commitBatch(): Promise<void> {
      throw new Error('Refusing write commit on read-only local test fixture.');
    },
  };
}

function createFirestoreRestStore(opts: {
  projectId: string;
  databaseId: string;
  emulatorHost: string | null;
  accessToken: string | null;
}): MigrationStore {
  const baseHost = opts.emulatorHost
    ? `http://${opts.emulatorHost.replace(/^https?:\/\//, '')}`
    : 'https://firestore.googleapis.com';
  const dbPath = `projects/${opts.projectId}/databases/${opts.databaseId}`;
  const documentsBase = `${baseHost}/v1/${dbPath}/documents`;
  const authHeader = opts.emulatorHost
    ? 'Bearer owner'
    : opts.accessToken
      ? `Bearer ${opts.accessToken}`
      : '';

  async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
    return retryWithBackoff(async () => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authHeader) {
        headers.Authorization = authHeader;
      }
      const resp = await fetch(url, { ...init, headers });
      if (!resp.ok) {
        const text = await resp.text();
        throw new FirestoreRestHttpError(resp.status, text, url);
      }
      return (await resp.json()) as T;
    });
  }

  async function listCollectionIds(collectionName: string): Promise<string[]> {
    const ids: string[] = [];
    let pageToken = '';
    while (true) {
      const params = new URLSearchParams({
        pageSize: '200',
        'mask.fieldPaths': 'uid',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const data = await apiFetch<{
        documents?: Array<{ name: string }>;
        nextPageToken?: string;
      }>(`${documentsBase}/${collectionName}?${params.toString()}`);

      for (const doc of data.documents ?? []) {
        const id = doc.name.split('/').pop();
        if (id) ids.push(id);
      }
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    return ids;
  }

  return {
    datasetLabel: opts.emulatorHost
      ? `[EMULATOR ${opts.emulatorHost}] ${opts.projectId} (${opts.databaseId})`
      : `[LIVE FIRESTORE] ${opts.projectId} (${opts.databaseId})`,
    isProductionTarget: !opts.emulatorHost,
    async listAllUserIds(): Promise<string[]> {
      const [profileIds, xpProfileIds] = await Promise.all([
        listCollectionIds('profiles'),
        listCollectionIds('xpProfiles'),
      ]);
      return Array.from(new Set([...profileIds, ...xpProfileIds])).sort();
    },
    async fetchUserBatch(uids: readonly string[]): Promise<MigrationUserInput[]> {
      if (uids.length === 0) return [];
      const docNames: string[] = [];
      for (const uid of uids) {
        docNames.push(`${dbPath}/documents/profiles/${uid}`);
        docNames.push(`${dbPath}/documents/xpProfiles/${uid}`);
        docNames.push(`${dbPath}/documents/profiles/${uid}/xpState/meta`);
        docNames.push(`${dbPath}/documents/xpAwardLocks/${uid}`);
      }

      const foundByName = new Map<
        string,
        { fields: Record<string, unknown>; updateTime: string | null }
      >();
      // batchGet supports up to 100 documents per request
      for (let i = 0; i < docNames.length; i += 100) {
        const chunk = docNames.slice(i, i + 100);
        const results = await apiFetch<
          Array<{
            found?: {
              name: string;
              fields?: Record<string, Record<string, unknown>>;
              updateTime?: string;
            };
          }>
        >(`${documentsBase}:batchGet`, {
          method: 'POST',
          body: JSON.stringify({ documents: chunk }),
        });
        for (const item of results) {
          if (item.found?.name) {
            foundByName.set(item.found.name, {
              fields: decodeFirestoreDocument(item.found),
              updateTime: typeof item.found.updateTime === 'string' ? item.found.updateTime : null,
            });
          }
        }
      }

      return uids.map((uid) => {
        const xpFound = foundByName.get(`${dbPath}/documents/xpProfiles/${uid}`);
        return {
          uid,
          profileDoc: foundByName.get(`${dbPath}/documents/profiles/${uid}`)?.fields ?? null,
          xpProfileDoc: xpFound?.fields ?? null,
          xpProfileUpdateTime: xpFound?.updateTime ?? null,
          xpStateDoc:
            foundByName.get(`${dbPath}/documents/profiles/${uid}/xpState/meta`)?.fields ?? null,
          xpAwardLockDoc: foundByName.get(`${dbPath}/documents/xpAwardLocks/${uid}`)?.fields ?? null,
        };
      });
    },
    async commitBatch(ops: readonly MigrationWriteOp[]): Promise<void> {
      if (ops.length === 0) return;
      const writes = ops.map((op) => buildFirestoreRestWrite(dbPath, op));

      await apiFetch(`${documentsBase}:commit`, {
        method: 'POST',
        body: JSON.stringify({ writes }),
      });
    },
  };
}

function loadAppletConfig(): { projectId: string; firestoreDatabaseId: string } | null {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return null;
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
    projectId?: string;
    firestoreDatabaseId?: string;
  };
  if (!raw.projectId) return null;
  return {
    projectId: raw.projectId,
    firestoreDatabaseId: typeof raw.firestoreDatabaseId === 'string' ? raw.firestoreDatabaseId : '',
  };
}

export function readCheckpoint(checkpointPath: string): Phase3CheckpointState | null {
  if (!fs.existsSync(checkpointPath)) return null;
  const raw = fs.readFileSync(checkpointPath, 'utf8');
  const parsed = JSON.parse(raw) as Phase3CheckpointState;
  if (
    !parsed ||
    parsed.version !== 1 ||
    typeof parsed.lastProcessedUid !== 'string' ||
    !parsed.summary
  ) {
    throw new Error(`Invalid Phase 3 checkpoint file format at ${checkpointPath}`);
  }
  return parsed;
}

export function writeCheckpointAtomic(checkpointPath: string, state: Phase3CheckpointState): void {
  const resolved = path.resolve(checkpointPath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(resolved)}.tmp.${process.pid}.${Date.now()}`
  );
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, resolved);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

export async function runMigrationJob(opts: {
  store: MigrationStore;
  dryRun: boolean;
  apply: boolean;
  checkpointPath: string | null;
  resume: boolean;
  batchSize: number;
  maxOpsPerCommit: number;
  verbose: boolean;
  now?: Date;
}): Promise<MigrationRunResult> {
  const { store } = opts;
  let checkpoint: Phase3CheckpointState | null = null;
  if (opts.resume && opts.checkpointPath) {
    checkpoint = readCheckpoint(opts.checkpointPath);
    if (checkpoint && checkpoint.datasetLabel && checkpoint.datasetLabel !== store.datasetLabel) {
      throw new Error(
        `Checkpoint dataset mismatch: checkpoint is for "${checkpoint.datasetLabel}" but active target is "${store.datasetLabel}".`
      );
    }
  }

  const allUids = await store.listAllUserIds();
  const resumedFromUid = checkpoint?.lastProcessedUid || null;
  const remainingUids = selectUidsForResume(allUids, checkpoint);

  const summary: MigrationSummary = checkpoint?.summary
    ? {
        ...createEmptyMigrationSummary(),
        ...checkpoint.summary,
        unresolvedOps: 0,
        unresolvedUids: [],
      }
    : createEmptyMigrationSummary();
  const userPlans: MigrationUserPlan[] = [];
  const unresolvedConflicts: UnresolvedMigrationConflict[] = [];
  let committedBatches = checkpoint?.committedBatches ?? 0;
  let committedWriteOps = checkpoint?.committedWriteOps ?? 0;
  let completedUserCount = checkpoint?.completedUserCount ?? 0;
  let safeLastProcessedUid = checkpoint?.lastProcessedUid ?? '';
  let carriedUnresolvedUids: string[] = [...(checkpoint?.unresolvedUids ?? [])];
  const now = opts.now ?? new Date();

  for (let i = 0; i < remainingUids.length; i += opts.batchSize) {
    const uidPage = remainingUids.slice(i, i + opts.batchSize);
    const userInputs = await store.fetchUserBatch(uidPage);
    const pageWriteOps: MigrationWriteOp[] = [];

    for (const userInput of userInputs) {
      const plan = planUserMigration(userInput, now);
      userPlans.push(plan);
      accumulateUserPlanIntoSummary(summary, plan);
      pageWriteOps.push(...plan.writeOps);
    }

    let pageUnresolvedUids: string[] = [];
    if (!opts.dryRun && opts.apply && pageWriteOps.length > 0) {
      const commitOutcome = await commitBatchWithConflictReplan({
        initialOps: pageWriteOps,
        maxOpsPerCommit: opts.maxOpsPerCommit,
        now,
        commitBatch: (ops) => store.commitBatch(ops),
        fetchUserBatch: (uids) => store.fetchUserBatch(uids),
      });
      committedBatches += commitOutcome.committedBatches;
      committedWriteOps += commitOutcome.committedWriteOps;
      summary.totalPlannedBatches += commitOutcome.committedBatches;
      summary.conflictReplans += commitOutcome.conflictReplans;
      summary.conflictSkippedOps += commitOutcome.conflictSkippedOps;
      summary.unresolvedOps += commitOutcome.unresolvedOpsCount;
      if (commitOutcome.unresolvedConflicts.length > 0) {
        unresolvedConflicts.push(...commitOutcome.unresolvedConflicts);
        pageUnresolvedUids = commitOutcome.unresolvedConflicts.map((c) => c.uid);
      }
    } else {
      const plannedCount = Math.ceil(pageWriteOps.length / Math.max(1, opts.maxOpsPerCommit));
      summary.totalPlannedBatches += plannedCount;
    }

    const cursorUpdate = computeSafeCheckpointCursor({
      prevLastProcessedUid: safeLastProcessedUid,
      pageUids: uidPage,
      existingUnresolvedUids: carriedUnresolvedUids,
      pageUnresolvedUids,
    });
    safeLastProcessedUid = cursorUpdate.lastProcessedUid;
    carriedUnresolvedUids = cursorUpdate.unresolvedUids;
    summary.unresolvedUids = carriedUnresolvedUids;

    completedUserCount += uidPage.length - pageUnresolvedUids.length;
    if (!opts.dryRun && opts.apply && opts.checkpointPath && uidPage.length > 0) {
      writeCheckpointAtomic(opts.checkpointPath, {
        version: 1,
        datasetLabel: store.datasetLabel,
        lastProcessedUid: safeLastProcessedUid,
        unresolvedUids: carriedUnresolvedUids,
        completedUserCount,
        committedWriteOps,
        committedBatches,
        summary,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  const reportText = formatMigrationSummaryReport({
    dryRun: opts.dryRun,
    datasetLabel: store.datasetLabel,
    batchUserSize: opts.batchSize,
    maxOpsPerCommit: opts.maxOpsPerCommit,
    resumedFromUid,
    summary,
    userPlans,
    unresolvedConflicts,
    verbose: opts.verbose,
  });

  const hasUnresolved = unresolvedConflicts.length > 0 || carriedUnresolvedUids.length > 0;
  return {
    exitCode: !opts.dryRun && opts.apply && hasUnresolved ? 1 : 0,
    reportText,
    summary,
    userPlans,
    unresolvedConflicts,
    lastProcessedUid: safeLastProcessedUid,
    unresolvedUids: carriedUnresolvedUids,
    resumedFromUid,
  };
}

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST?.trim() || null;
  const appletConfig = loadAppletConfig();

  let store: MigrationStore;
  if (opts.fixturePath) {
    const resolved = path.resolve(process.cwd(), opts.fixturePath);
    if (!fs.existsSync(resolved)) {
      console.error(`[ERROR] Test fixture not found: ${resolved}`);
      process.exit(1);
    }
    if (opts.apply) {
      console.error('[ERROR] --apply cannot be used with a read-only --fixture test dataset.');
      process.exit(1);
    }
    store = createFixtureStore(resolved);
  } else {
    // Safety stop before connecting to production!
    if (!emulatorHost && !opts.readLive && !opts.apply) {
      console.error(
        [
          '[SAFE STOP] No local Firestore emulator (FIRESTORE_EMULATOR_HOST) or --fixture test dataset was specified.',
          'Refusing to connect to the live production database automatically.',
          'To test safely offline, run:',
          '  npx tsx scripts/migratePhase3XpPrivacy.ts --dry-run --fixture scripts/fixtures/phase3-sample-test-dataset.json',
        ].join('\n')
      );
      process.exit(2);
    }

    const validation = resolveAndValidateTargetConfig({
      emulatorHost,
      apply: opts.apply,
      allowProduction: opts.allowProduction,
      cliProjectId: opts.projectId,
      cliDatabaseId: opts.databaseId,
      confirmProject: opts.confirmProject,
      confirmDatabase: opts.confirmDatabase,
      appletProjectId: appletConfig?.projectId ?? null,
      appletDatabaseId: appletConfig?.firestoreDatabaseId ?? null,
    });

    if (!validation.ok) {
      console.error(validation.error);
      process.exit(validation.exitCode);
    }

    const accessToken = emulatorHost
      ? null
      : process.env.GOOGLE_OAUTH_ACCESS_TOKEN?.trim() || null;

    if (!emulatorHost && !accessToken) {
      console.error(
        '[SAFE STOP] Missing GOOGLE_OAUTH_ACCESS_TOKEN for live Firestore REST access. Stopping before connecting to production.'
      );
      process.exit(2);
    }

    if (!opts.dryRun && opts.apply) {
      console.log(
        `[APPLY TARGET] Project: ${validation.projectId} | Database: ${validation.databaseId}`
      );
    }

    store = createFirestoreRestStore({
      projectId: validation.projectId,
      databaseId: validation.databaseId,
      emulatorHost,
      accessToken,
    });
  }

  const result = await runMigrationJob({
    store,
    dryRun: opts.dryRun,
    apply: opts.apply,
    checkpointPath: opts.checkpointPath,
    resume: opts.resume,
    batchSize: opts.batchSize,
    maxOpsPerCommit: opts.maxOpsPerCommit,
    verbose: opts.verbose,
  });

  console.log(result.reportText);

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          dryRun: opts.dryRun,
          datasetLabel: store.datasetLabel,
          resumedFromUid: result.resumedFromUid,
          lastProcessedUid: result.lastProcessedUid,
          unresolvedUids: result.unresolvedUids,
          unresolvedConflicts: result.unresolvedConflicts,
          summary: result.summary,
          userPlans: result.userPlans,
        },
        null,
        2
      )
    );
  }

  if (result.exitCode !== 0) {
    console.error(
      `[MIGRATION INCOMPLETE] Unresolved conflict operations remain for UID(s): ${result.unresolvedUids.join(', ')}. Checkpoint pinned at "${result.lastProcessedUid || '(start)'}". Re-run with --resume to retry.`
    );
    process.exit(result.exitCode);
  }
}

const isEntryPoint =
  Boolean(process.argv[1]) &&
  fs.realpathSync(path.resolve(process.argv[1])) ===
    fs.realpathSync(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  void main().catch((err) => {
    console.error('[MIGRATION ERROR]', err);
    process.exit(1);
  });
}
