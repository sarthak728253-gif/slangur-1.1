import {
  CommentRecord,
  CommentThread,
  ProfileStats,
  SLANG_CATEGORIES,
  SlangCategory,
  SlangEntry,
  SlangSubmissionInput,
  SortOption,
  ValidationResult,
  VoteDirection,
  VoteMap,
} from '../types/slang';

export const TERM_MAX_LENGTH = 40;
export const DEFINITION_MAX_LENGTH = 300;
export const EXAMPLE_MAX_LENGTH = 200;
export const COMMENT_MAX_LENGTH = 400;

// Basic client-side moderation safeguard patterns for obvious abuse/spam
const BLOCKED_TERMS_PATTERN =
  /\b(kys|kill\s*yourself|n[i1]gg[ae3]r|f[a@]gg[o0]t|r[e3]t[a@]rd|slurtestblocked)\b/i;

export function normalizeTerm(term: string): string {
  return term
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ');
}

export function slugifyTerm(term: string): string {
  const cleaned = term
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'slang-word';
}

export function createUniqueSlug(term: string, existingSlugs: Iterable<string>): string {
  const base = slugifyTerm(term);
  const slugSet = new Set(Array.from(existingSlugs, (s) => s.toLowerCase()));
  if (!slugSet.has(base)) {
    return base;
  }
  let suffix = 2;
  while (slugSet.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function findDuplicateTerm(
  term: string,
  entries: Pick<SlangEntry, 'term' | 'slug'>[]
): Pick<SlangEntry, 'term' | 'slug'> | undefined {
  const normalized = normalizeTerm(term);
  if (!normalized) return undefined;
  return entries.find((entry) => normalizeTerm(entry.term) === normalized);
}

export function validateSlangSubmission(
  input: SlangSubmissionInput,
  existingEntries: Pick<SlangEntry, 'term' | 'slug'>[]
): ValidationResult {
  const errors: ValidationResult['errors'] = {};
  const trimmedTerm = input.term.trim();
  const trimmedDef = input.definition.trim();
  const trimmedExample = (input.example ?? '').trim();

  if (!trimmedTerm) {
    errors.term = 'Drop the slang term first — this field is required.';
  } else if (trimmedTerm.length < 2) {
    errors.term = 'Keep it at least 2 characters so people can actually search it.';
  } else if (trimmedTerm.length > TERM_MAX_LENGTH) {
    errors.term = `Slang terms must be ${TERM_MAX_LENGTH} characters or fewer.`;
  } else if (BLOCKED_TERMS_PATTERN.test(trimmedTerm)) {
    errors.term = 'This term violates our community guidelines against harassment or slurs.';
  }

  let duplicateSlug: string | undefined;
  if (!errors.term && trimmedTerm) {
    const dup = findDuplicateTerm(trimmedTerm, existingEntries);
    if (dup) {
      errors.term = `"${dup.term}" is already on Slangur. Raise or drag the existing entry or pitch a fresh phrase.`;
      duplicateSlug = dup.slug;
    }
  }

  if (!trimmedDef) {
    errors.definition = 'Tell the internet what it means — a definition is required.';
  } else if (trimmedDef.length < 10) {
    errors.definition = 'Give a little more context (at least 10 characters).';
  } else if (trimmedDef.length > DEFINITION_MAX_LENGTH) {
    errors.definition = `Definitions must be ${DEFINITION_MAX_LENGTH} characters or fewer.`;
  } else if (BLOCKED_TERMS_PATTERN.test(trimmedDef)) {
    errors.definition = 'Please keep definitions respectful and free of hate speech or harassment.';
  }

  if (trimmedExample.length > EXAMPLE_MAX_LENGTH) {
    errors.example = `Example sentences must be ${EXAMPLE_MAX_LENGTH} characters or fewer.`;
  } else if (trimmedExample && BLOCKED_TERMS_PATTERN.test(trimmedExample)) {
    errors.example = 'Please keep example sentences aligned with our community guidelines.';
  }

  if (!input.category || !SLANG_CATEGORIES.includes(input.category as SlangCategory)) {
    errors.category = 'Pick the culture category that fits best.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    duplicateSlug,
  };
}

export function applyVoteTransition(
  currentVote: VoteDirection | undefined,
  action: VoteDirection,
  currentScore: number
): { nextVote: VoteDirection | undefined; nextScore: number } {
  if (currentVote === action) {
    // Toggle off active vote
    const delta = action === 'up' ? -1 : 1;
    return { nextVote: undefined, nextScore: currentScore + delta };
  }

  if (!currentVote) {
    const delta = action === 'up' ? 1 : -1;
    return { nextVote: action, nextScore: currentScore + delta };
  }

  // Switching direction (up -> down = -2, down -> up = +2)
  const delta = action === 'up' ? 2 : -2;
  return { nextVote: action, nextScore: currentScore + delta };
}

export function computeTrendingWeight(entry: SlangEntry, nowMs = Date.now()): number {
  const createdMs = Date.parse(entry.createdAt);
  const ageDays = Number.isNaN(createdMs)
    ? 30
    : Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60 * 24));
  // Balance vote velocity with recency so fresh viral words rise alongside classics
  const recencyBoost = 1 / Math.pow(ageDays + 4, 0.42);
  const featuredBoost = entry.featured ? 1.08 : 1;
  return (entry.score + 50) * recencyBoost * featuredBoost;
}

export function filterAndSortSlang(
  entries: SlangEntry[],
  options: {
    query?: string;
    category?: SlangCategory | 'All';
    sort?: SortOption;
    nowMs?: number;
  }
): SlangEntry[] {
  const normalizedQuery = (options.query ?? '').trim().toLowerCase();
  const category = options.category ?? 'All';
  const sort = options.sort ?? 'trending';
  const nowMs = options.nowMs ?? Date.now();

  const filtered = entries.filter((entry) => {
    if (category !== 'All' && entry.category !== category) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = [
      entry.term,
      entry.definition,
      entry.example ?? '',
      entry.category,
      entry.creatorUsername,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const sorted = [...filtered];
  if (sort === 'newest') {
    sorted.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } else if (sort === 'most-voted') {
    sorted.sort((a, b) => b.score - a.score || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } else {
    sorted.sort(
      (a, b) =>
        computeTrendingWeight(b, nowMs) - computeTrendingWeight(a, nowMs) || b.score - a.score
    );
  }

  return sorted;
}

export function getRelatedSlang(
  target: SlangEntry,
  allEntries: SlangEntry[],
  limit = 3
): SlangEntry[] {
  const candidates = allEntries.filter((e) => e.id !== target.id);
  const sameCategory = candidates
    .filter((e) => e.category === target.category)
    .sort((a, b) => b.score - a.score);
  const others = candidates
    .filter((e) => e.category !== target.category)
    .sort((a, b) => b.score - a.score);
  return [...sameCategory, ...others].slice(0, limit);
}

export function computeProfileStats(
  username: string,
  entries: SlangEntry[],
  userVotes: VoteMap
): ProfileStats {
  const lower = username.toLowerCase();
  const authored = entries.filter((e) => e.creatorUsername.toLowerCase() === lower);
  const totalVotesReceived = authored.reduce((acc, e) => acc + e.score, 0);
  const votesCastCount = Object.keys(userVotes).length;
  return {
    publishedCount: authored.length,
    totalVotesReceived,
    contributionsCount: authored.length + votesCastCount,
  };
}

export function validateUsername(username: string): string | null {
  const clean = username.trim().replace(/^@/, '');
  if (clean.length < 3 || clean.length > 24) {
    return 'Usernames must be between 3 and 24 characters.';
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(clean)) {
    return 'Use only letters, numbers, dots, underscores, or hyphens.';
  }
  return null;
}

export function formatShortDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthYear(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function validateCommentBody(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) {
    return 'Write something before posting.';
  }
  if (trimmed.length > COMMENT_MAX_LENGTH) {
    return `Keep comments ${COMMENT_MAX_LENGTH} characters or fewer.`;
  }
  if (BLOCKED_TERMS_PATTERN.test(trimmed)) {
    return 'Please keep comments respectful and free of harassment or slurs.';
  }
  return null;
}

export function organizeCommentThreads(comments: CommentRecord[]): CommentThread[] {
  const sorted = [...comments].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
  );
  const topLevel = sorted.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, CommentRecord[]>();

  for (const item of sorted) {
    if (item.parentId) {
      const list = repliesByParent.get(item.parentId) ?? [];
      list.push(item);
      repliesByParent.set(item.parentId, list);
    }
  }

  return topLevel.map((comment) => ({
    comment,
    replies: repliesByParent.get(comment.id) ?? [],
  }));
}

export function isValidEditorialImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/src/assets/images/') ||
    /^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/.test(trimmed)
  );
}
