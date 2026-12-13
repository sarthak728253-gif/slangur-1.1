import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVoteTransition,
  computeProfileStats,
  createUniqueSlug,
  filterAndSortSlang,
  findDuplicateTerm,
  isValidEditorialImageUrl,
  organizeCommentThreads,
  slugifyTerm,
  validateCommentBody,
  validateSlangSubmission,
  validateUsername,
} from './slangLogic';
import { CommentRecord, SlangEntry } from '../types/slang';

const sampleEntries: SlangEntry[] = [
  {
    id: '1',
    slug: 'delulu',
    term: 'Delulu',
    definition: 'Being playfully delusional with relentless optimism.',
    example: 'I am delulu enough to think I can finish this tonight.',
    category: 'Internet Culture',
    creatorUsername: 'maya.wav',
    createdAt: '2026-11-20T10:00:00.000Z',
    score: 940,
    featured: true,
  },
  {
    id: '2',
    slug: 'cooked',
    term: 'Cooked',
    definition: 'Completely out of luck or beyond saving after a bad move.',
    example: 'Forgot the midterm was today, I am actually cooked.',
    category: 'School & College',
    creatorUsername: 'kai.zip',
    createdAt: '2026-12-10T10:00:00.000Z',
    score: 615,
  },
  {
    id: '3',
    slug: 'npc',
    term: 'NPC',
    definition: 'Someone acting on autopilot with scripted reactions.',
    category: 'Gaming',
    creatorUsername: 'devon.jpg',
    createdAt: '2026-12-12T10:00:00.000Z',
    score: 1200,
  },
];

test('slugifyTerm and createUniqueSlug handle punctuation and collisions', () => {
  assert.equal(slugifyTerm('No cap!'), 'no-cap');
  assert.equal(slugifyTerm('  Touch   Grass  '), 'touch-grass');
  assert.equal(createUniqueSlug('Delulu', ['delulu', 'delulu-2']), 'delulu-3');
});

test('applyVoteTransition enforces one active vote per user with toggle and switch', () => {
  const up = applyVoteTransition(undefined, 'up', 100);
  assert.deepEqual(up, { nextVote: 'up', nextScore: 101 });

  const toggledOff = applyVoteTransition('up', 'up', 101);
  assert.deepEqual(toggledOff, { nextVote: undefined, nextScore: 100 });

  const switchedDown = applyVoteTransition('up', 'down', 101);
  assert.deepEqual(switchedDown, { nextVote: 'down', nextScore: 99 });

  const switchedUp = applyVoteTransition('down', 'up', 99);
  assert.deepEqual(switchedUp, { nextVote: 'up', nextScore: 101 });
});

test('validateSlangSubmission enforces required fields, limits, duplicate check, and moderation', () => {
  const empty = validateSlangSubmission(
    { term: '', definition: '', category: '' },
    sampleEntries
  );
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.term);
  assert.ok(empty.errors.definition);
  assert.ok(empty.errors.category);

  const duplicate = validateSlangSubmission(
    {
      term: '  DELULU!! ',
      definition: 'Playfully unrealistic optimism about everything.',
      category: 'Internet Culture',
    },
    sampleEntries
  );
  assert.equal(duplicate.valid, false);
  assert.equal(duplicate.duplicateSlug, 'delulu');

  const blocked = validateSlangSubmission(
    {
      term: 'slurtestblocked',
      definition: 'This should be flagged by basic safety rules.',
      category: 'Memes',
    },
    sampleEntries
  );
  assert.equal(blocked.valid, false);
  assert.ok(blocked.errors.term);

  const valid = validateSlangSubmission(
    {
      term: 'Chronically Online',
      definition: 'Spending so much time on the internet that meme lore becomes daily reality.',
      example: 'Explaining that reference took five minutes, I am chronically online.',
      category: 'Internet Culture',
    },
    sampleEntries
  );
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('findDuplicateTerm matches case-insensitively across whitespace', () => {
  const hit = findDuplicateTerm('  delulu ', sampleEntries);
  assert.equal(hit?.slug, 'delulu');
  assert.equal(findDuplicateTerm('Aura', sampleEntries), undefined);
});

test('filterAndSortSlang filters by query and category and sorts correctly', () => {
  const gaming = filterAndSortSlang(sampleEntries, { category: 'Gaming' });
  assert.equal(gaming.length, 1);
  assert.equal(gaming[0].slug, 'npc');

  const queryMatch = filterAndSortSlang(sampleEntries, { query: 'midterm' });
  assert.equal(queryMatch.length, 1);
  assert.equal(queryMatch[0].slug, 'cooked');

  const newest = filterAndSortSlang(sampleEntries, { sort: 'newest' });
  assert.deepEqual(
    newest.map((e) => e.slug),
    ['npc', 'cooked', 'delulu']
  );

  const mostVoted = filterAndSortSlang(sampleEntries, { sort: 'most-voted' });
  assert.deepEqual(
    mostVoted.map((e) => e.slug),
    ['npc', 'delulu', 'cooked']
  );
});

test('computeProfileStats aggregates published terms, votes received, and contributions', () => {
  const stats = computeProfileStats('kai.zip', sampleEntries, { '1': 'up', '3': 'down' });
  assert.equal(stats.publishedCount, 1);
  assert.equal(stats.totalVotesReceived, 615);
  assert.equal(stats.contributionsCount, 3);
});

test('validateUsername accepts clean handles and rejects invalid formats', () => {
  assert.equal(validateUsername('kai.zip'), null);
  assert.ok(validateUsername('a'));
  assert.ok(validateUsername('bad name!'));
});

test('validateCommentBody enforces required text, length limit, and moderation filter', () => {
  assert.ok(validateCommentBody('   '));
  assert.ok(validateCommentBody('a'.repeat(401)));
  assert.ok(validateCommentBody('slurtestblocked'));
  assert.equal(validateCommentBody('Actually heard this on campus today.'), null);
});

test('organizeCommentThreads groups replies chronologically beneath parent comments', () => {
  const raw: CommentRecord[] = [
    {
      id: 'c2',
      slangId: '1',
      slangSlug: 'delulu',
      slangTerm: 'Delulu',
      parentId: 'c1',
      authorUid: 'u2',
      authorUsername: 'kai.zip',
      body: 'Second reply',
      createdAt: '2026-12-12T12:00:00.000Z',
      updatedAt: '2026-12-12T12:00:00.000Z',
    },
    {
      id: 'c1',
      slangId: '1',
      slangSlug: 'delulu',
      slangTerm: 'Delulu',
      parentId: '',
      authorUid: 'u1',
      authorUsername: 'maya.wav',
      body: 'Top-level take',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
    {
      id: 'c3',
      slangId: '1',
      slangSlug: 'delulu',
      slangTerm: 'Delulu',
      parentId: 'c1',
      authorUid: 'u3',
      authorUsername: 'zoe.ctrl',
      body: 'First reply',
      createdAt: '2026-12-12T11:00:00.000Z',
      updatedAt: '2026-12-12T11:00:00.000Z',
    },
  ];
  const threads = organizeCommentThreads(raw);
  assert.equal(threads.length, 1);
  assert.equal(threads[0].comment.id, 'c1');
  assert.deepEqual(
    threads[0].replies.map((r) => r.id),
    ['c3', 'c2']
  );
});

test('isValidEditorialImageUrl allows https, curated assets, and hosted uploads while blocking unsafe schemes', () => {
  assert.equal(isValidEditorialImageUrl('https://res.cloudinary.com/demo/image/upload/sample.jpg'), true);
  assert.equal(isValidEditorialImageUrl('/uploads/550e8400-e29b-41d4-a716-446655440000.png'), true);
  assert.equal(isValidEditorialImageUrl('/src/assets/images/slang_delulu.jpg'), true);
  assert.equal(isValidEditorialImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidEditorialImageUrl('data:image/png;base64,abc'), false);
  assert.equal(isValidEditorialImageUrl('/uploads/../etc/passwd.png'), false);
});
