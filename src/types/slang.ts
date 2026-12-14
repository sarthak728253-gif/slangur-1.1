export type SlangCategory =
  | 'Internet Culture'
  | 'Gaming'
  | 'Relationships'
  | 'School & College'
  | 'Memes'
  | 'Pop Culture'
  | 'Everyday Life';

export const SLANG_CATEGORIES: SlangCategory[] = [
  'Internet Culture',
  'Gaming',
  'Relationships',
  'School & College',
  'Memes',
  'Pop Culture',
  'Everyday Life',
];

export type SortOption = 'trending' | 'newest' | 'most-voted';

export type VoteDirection = 'up' | 'down';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface UserProfile {
  id: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
  joinedAt: string; // ISO date string
  isPublic: boolean;
}

export interface SlangEntry {
  id: string;
  slug: string;
  term: string;
  definition: string;
  example?: string;
  category: SlangCategory;
  creatorUid?: string;
  creatorUsername: string;
  createdAt: string; // ISO date string
  imageUrl?: string;
  imageCaption?: string;
  score: number;
  uniqueRaisesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
  lastEngagementAt?: string; // ISO date string
  featured?: boolean;
  accentColor?: 'pink' | 'blue' | 'mint' | 'acid';
  isCloud?: boolean;
}

export interface SavedSlangRecord {
  uid: string;
  slangId: string;
  slug: string;
  term: string;
  createdAt: string;
}

export interface VoteMap {
  [slangId: string]: VoteDirection;
}

export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface ReportRecord {
  id: string;
  slangId: string;
  slangTerm: string;
  reason: string;
  details: string;
  reportedBy: string;
  reporterUid?: string;
  status: ReportStatus;
  reviewedByUid?: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CommentRecord {
  id: string;
  slangId: string;
  slangSlug: string;
  slangTerm: string;
  parentId: string; // "" for top-level comment, parent commentId for a reply
  authorUid: string;
  authorUsername: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommentThread {
  comment: CommentRecord;
  replies: CommentRecord[];
}

export interface SlangSubmissionInput {
  term: string;
  definition: string;
  example?: string;
  category: SlangCategory | '';
  imageUrl?: string;
  imageCaption?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: {
    term?: string;
    definition?: string;
    example?: string;
    category?: string;
    general?: string;
  };
  duplicateSlug?: string;
}

export interface ProfileStats {
  publishedCount: number;
  totalVotesReceived: number;
  contributionsCount: number;
}
