import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  MessageSquare,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { formatRelativeTime } from '../lib/feedLogic';
import { SlangEntry } from '../types/slang';
import { EditorialImage } from './EditorialImage';
import { RoleBadge } from './RoleBadge';
import { VoteControls } from './VoteControls';

interface FeedSlangCardProps {
  entry: SlangEntry;
  onOpenComments: (entry: SlangEntry) => void;
  onSeen?: (slangId: string) => void;
}

const ACCENT_BAR: Record<NonNullable<SlangEntry['accentColor']>, string> = {
  pink: 'bg-[#E95B9C]',
  blue: 'bg-[#8CCBFA]',
  mint: 'bg-[#A6DDAA]',
  acid: 'bg-[#F1F56A]',
};

const ACCENT_UNDERLINE: Record<NonNullable<SlangEntry['accentColor']>, string> = {
  pink: 'decoration-[#E95B9C]',
  blue: 'decoration-[#8CCBFA]',
  mint: 'decoration-[#A6DDAA]',
  acid: 'decoration-[#080808] dark:decoration-[#F1F56A]',
};

export function FeedSlangCard({
  entry,
  onOpenComments,
  onSeen,
}: FeedSlangCardProps) {
  const {
    firebaseUser,
    currentUser,
    savedSlangIds,
    toggleSaveSlang,
    getUserByUsername,
  } = useSlang();
  const { recordSlangShare, getXpProfileByUid, getXpProfileByUsername } = useXp();

  const cardRef = useRef<HTMLElement | null>(null);
  const seenReportedRef = useRef(false);

  const [shareState, setShareState] = useState<'idle' | 'shared'>('idle');
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [savingBusy, setSavingBusy] = useState(false);

  const isSaved = Boolean(savedSlangIds[entry.id]);
  const creatorProfile = getUserByUsername(entry.creatorUsername);
  const creatorXp =
    getXpProfileByUid(entry.creatorUid) ?? getXpProfileByUsername(entry.creatorUsername);
  const avatarUrl = creatorProfile?.avatarUrl ?? creatorXp?.avatarUrl ?? null;

  const accentBar = ACCENT_BAR[entry.accentColor ?? 'pink'];
  const accentUnderline = ACCENT_UNDERLINE[entry.accentColor ?? 'pink'];
  const relativeTime = formatRelativeTime(entry.createdAt);
  const commentsCount = entry.commentsCount ?? 0;

  // Record a slang as seen ONLY when >= 55% of the card stays visible in the viewport for 650ms
  useEffect(() => {
    if (!onSeen || seenReportedRef.current) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    let dwellTimer: number | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries[0];
        if (!hit) return;
        if (hit.isIntersecting && hit.intersectionRatio >= 0.55) {
          if (dwellTimer === null && !seenReportedRef.current) {
            dwellTimer = window.setTimeout(() => {
              seenReportedRef.current = true;
              onSeen(entry.id);
              observer.disconnect();
            }, 650);
          }
        } else if (dwellTimer !== null) {
          window.clearTimeout(dwellTimer);
          dwellTimer = null;
        }
      },
      { threshold: [0.55] }
    );

    observer.observe(node);

    return () => {
      if (dwellTimer !== null) window.clearTimeout(dwellTimer);
      observer.disconnect();
    };
  }, [entry.id, onSeen]);

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const canonicalUrl = `${window.location.origin}/slang/${entry.slug}`;
    let sharedSuccessfully = false;

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${entry.term} — slangur.`,
          text: `"${entry.term}": ${entry.definition}`,
          url: canonicalUrl,
        });
        sharedSuccessfully = true;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (!sharedSuccessfully) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(canonicalUrl);
        }
      } catch {
        // Clipboard API may be restricted in sandboxed frames
      }
      sharedSuccessfully = true;
    }

    setShareState('shared');
    window.setTimeout(() => setShareState('idle'), 2200);

    if (sharedSuccessfully && firebaseUser && currentUser) {
      const res = await recordSlangShare(entry);
      if (res.sharerAwarded) {
        setShareToast('+5 XP');
        window.setTimeout(() => setShareToast(null), 2800);
      }
    }
  };

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (savingBusy) return;
    setSavingBusy(true);
    try {
      await toggleSaveSlang(entry);
    } finally {
      setSavingBusy(false);
    }
  };

  const handleCommentsClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onOpenComments(entry);
  };

  return (
    <article
      ref={cardRef}
      data-testid={`feed-card-${entry.id}`}
      className="relative border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] transition-colors"
    >
      {/* Subtle 3px editorial color bar at top edge */}
      <div className={`h-1 w-full ${accentBar}`} aria-hidden="true" />

      <div className="p-4 sm:p-6">
        {/* Card Header: Creator Avatar + Handle + Role Badge + Category & Timestamp */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={`/profile/${entry.creatorUsername}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={`View @${entry.creatorUsername}'s profile`}
              className="h-10 w-10 shrink-0 overflow-hidden border-2 border-[#080808] dark:border-[#F8F7EF]/35 bg-[#080808] text-[#F1F56A] flex items-center justify-center font-display text-sm hover:opacity-90 transition-opacity"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`@${entry.creatorUsername}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{entry.creatorUsername.slice(0, 2).toUpperCase()}</span>
              )}
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Link
                  to={`/profile/${entry.creatorUsername}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-sm font-bold text-[#080808] dark:text-[#F8F7EF] hover:underline decoration-[#E95B9C] decoration-2 underline-offset-2 truncate"
                >
                  @{entry.creatorUsername}
                </Link>
                {creatorXp && (
                  <RoleBadge
                    level={creatorXp.level}
                    title={creatorXp.activeRoleTitle}
                    isCustom={Boolean(creatorXp.customRoleTitle && creatorXp.customRoleUnlocked)}
                    size="sm"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-[#080808]/60 dark:text-[#F8F7EF]/60">
                <span>{entry.category}</span>
                {relativeTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <time dateTime={entry.createdAt} className="font-mono text-[11px]">
                      {relativeTime}
                    </time>
                  </>
                )}
              </div>
            </div>
          </div>

          <Link
            to={`/slang/${entry.slug}`}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Open full entry for ${entry.term}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-[#080808]/65 hover:text-[#080808] dark:text-[#F8F7EF]/65 dark:hover:text-[#F1F56A] transition-colors"
            title="Open full entry"
          >
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </header>

        {/* Core Slang Body */}
        <div className="mt-4">
          <Link
            to={`/slang/${entry.slug}`}
            className="block group/term focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]"
          >
            <h2
              className={`font-display text-[1.75rem] sm:text-[2.1rem] leading-[1.0] tracking-tight text-[#080808] dark:text-[#F8F7EF] group-hover/term:underline ${accentUnderline} decoration-4 underline-offset-4 break-words`}
            >
              {entry.term}
            </h2>
          </Link>

          <p className="mt-3 text-[15px] sm:text-base leading-relaxed text-[#080808]/90 dark:text-[#F8F7EF]/90">
            {entry.definition}
          </p>

          {entry.example && entry.example.trim().length > 0 && (
            <blockquote className="mt-3.5 pl-3.5 border-l-2 border-[#080808]/35 dark:border-[#F1F56A]/55 text-sm italic leading-relaxed text-[#080808]/75 dark:text-[#F8F7EF]/75">
              “{entry.example}”
            </blockquote>
          )}
        </div>

        {/* Optional Media — only rendered when the entry genuinely has an image */}
        {entry.imageUrl && (
          <Link
            to={`/slang/${entry.slug}`}
            className="mt-4 block overflow-hidden border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010]"
          >
            <EditorialImage
              src={entry.imageUrl}
              alt={entry.imageCaption || `Visual for ${entry.term}`}
              fallbackLabel={entry.term}
              accent={entry.accentColor}
              className="aspect-[16/10] w-full"
              imgClassName="hover:scale-[1.02]"
            />
            {entry.imageCaption && (
              <p className="px-3 py-2 text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
                {entry.imageCaption}
              </p>
            )}
          </Link>
        )}

        {/* Action Bar: Raise, Comment, Share, Save */}
        <footer className="mt-5 pt-3.5 border-t border-[#080808]/12 dark:border-[#F8F7EF]/12 flex flex-wrap items-center justify-between gap-2">
          <div onClick={(e) => e.stopPropagation()}>
            <VoteControls slangId={entry.id} term={entry.term} score={entry.score} />
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {/* Comment */}
            <button
              type="button"
              onClick={handleCommentsClick}
              aria-label={`Comments for ${entry.term}`}
              data-testid={`feed-comment-btn-${entry.id}`}
              className="inline-flex h-10 min-w-[44px] items-center justify-center gap-1.5 px-2.5 text-xs font-semibold text-[#080808] dark:text-[#F8F7EF] hover:bg-[#F1F56A] dark:hover:bg-[#252525] border border-transparent hover:border-[#080808] dark:hover:border-[#F8F7EF]/30 transition-colors cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" strokeWidth={2.2} />
              <span className="font-mono tabular-nums">
                {commentsCount > 0 ? commentsCount : 'Reply'}
              </span>
            </button>

            {/* Share */}
            <button
              type="button"
              onClick={(e) => void handleShare(e)}
              aria-label={`Share ${entry.term}`}
              data-testid={`feed-share-btn-${entry.id}`}
              className={`inline-flex h-10 min-w-[44px] items-center justify-center gap-1.5 px-2.5 text-xs font-semibold border transition-colors cursor-pointer ${
                shareState === 'shared'
                  ? 'border-[#080808] bg-[#A6DDAA] text-[#080808]'
                  : 'border-transparent text-[#080808] dark:text-[#F8F7EF] hover:bg-[#8CCBFA]/45 dark:hover:bg-[#252525] hover:border-[#080808] dark:hover:border-[#F8F7EF]/30'
              }`}
            >
              {shareState === 'shared' ? (
                <Check className="h-4 w-4" strokeWidth={2.5} />
              ) : (
                <Share2 className="h-4 w-4" strokeWidth={2.2} />
              )}
              <span className="hidden sm:inline whitespace-nowrap">
                {shareToast ?? (shareState === 'shared' ? 'Copied' : 'Share')}
              </span>
            </button>

            {/* Card Studio */}
            <Link
              to={`/studio/${entry.slug}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Design share card for ${entry.term}`}
              data-testid={`feed-card-studio-btn-${entry.id}`}
              title="Design Share Card"
              className="inline-flex h-10 min-w-[44px] items-center justify-center gap-1.5 px-2.5 text-xs font-semibold border border-transparent text-[#080808] dark:text-[#F8F7EF] hover:bg-[#F1F56A] dark:hover:bg-[#252525] hover:border-[#080808] dark:hover:border-[#F1F56A] transition-colors"
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.2} />
              <span className="hidden sm:inline whitespace-nowrap">Card</span>
            </Link>

            {/* Save */}
            <button
              type="button"
              disabled={savingBusy}
              onClick={(e) => void handleSave(e)}
              aria-pressed={isSaved}
              aria-label={isSaved ? `Remove ${entry.term} from saved` : `Save ${entry.term}`}
              data-testid={`feed-save-btn-${entry.id}`}
              className={`inline-flex h-10 min-w-[44px] items-center justify-center gap-1 px-2.5 text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                isSaved
                  ? 'border-[#080808] bg-[#080808] text-[#F1F56A] dark:border-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                  : 'border-transparent text-[#080808] dark:text-[#F8F7EF] hover:bg-[#E95B9C]/25 dark:hover:bg-[#252525] hover:border-[#080808] dark:hover:border-[#F8F7EF]/30'
              }`}
              title={isSaved ? 'Saved' : 'Save slang'}
            >
              <Bookmark
                className="h-4 w-4"
                strokeWidth={2.2}
                fill={isSaved ? 'currentColor' : 'none'}
              />
              <span className="sr-only sm:not-sr-only whitespace-nowrap">
                {isSaved ? 'Saved' : 'Save'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </article>
  );
}
