import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CornerDownRight, LogIn, MessageSquare, Trash2 } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { toIsoDate, useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import {
  COMMENT_MAX_LENGTH,
  formatShortDate,
  organizeCommentThreads,
} from '../lib/slangLogic';
import { CommentRecord, SlangEntry } from '../types/slang';
import { Button } from './Button';
import { editorialInputClass } from './FormField';
import { RoleBadge } from './RoleBadge';

interface CommentsSectionProps {
  entry: SlangEntry;
}

export function CommentsSection({ entry }: CommentsSectionProps) {
  const {
    firebaseUser,
    currentUser,
    isAdmin,
    openAuthModal,
    postComment,
    deleteComment,
  } = useSlang();
  const { getXpProfileByUid, getXpProfileByUsername, ensureXpProfilesLoaded } = useXp();

  const [rawComments, setRawComments] = useState<CommentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  // Active reply state
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [postingReply, setPostingReply] = useState(false);

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Live comments subscription for this slang entry (single-field index, sorted in client)
  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(db, 'comments'),
      where('slangId', '==', entry.id),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: CommentRecord[] = snapshot.docs.map((snap) => {
          const d = snap.data();
          return {
            id: snap.id,
            slangId: String(d.slangId ?? entry.id),
            slangSlug: String(d.slangSlug ?? entry.slug),
            slangTerm: String(d.slangTerm ?? entry.term),
            parentId: String(d.parentId ?? ''),
            authorUid: String(d.authorUid ?? ''),
            authorUsername: String(d.authorUsername ?? 'member'),
            body: String(d.body ?? ''),
            createdAt: toIsoDate(d.createdAt),
            updatedAt: toIsoDate(d.updatedAt),
          };
        });
        setRawComments(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, 'comments');
        } catch {
          // Non-fatal: keep article readable even if comment stream encounters an error
        }
      }
    );
    return unsub;
  }, [entry.id, entry.slug, entry.term]);

  useEffect(() => {
    if (rawComments.length === 0) return;
    const uids = Array.from(new Set(rawComments.map((c) => c.authorUid).filter(Boolean)));
    if (uids.length > 0) {
      void ensureXpProfilesLoaded(uids);
    }
  }, [rawComments, ensureXpProfilesLoaded]);

  const threads = useMemo(() => organizeCommentThreads(rawComments), [rawComments]);
  const totalCount = rawComments.length;

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posting) return;
    setFormError(null);
    setPosting(true);
    try {
      const res = await postComment({
        slangId: entry.id,
        slangSlug: entry.slug,
        slangTerm: entry.term,
        body,
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Could not post comment.');
        return;
      }
      setBody('');
    } finally {
      setPosting(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if (postingReply) return;
    setReplyError(null);
    setPostingReply(true);
    try {
      const res = await postComment({
        slangId: entry.id,
        slangSlug: entry.slug,
        slangTerm: entry.term,
        body: replyBody,
        parentId,
      });
      if (!res.ok) {
        setReplyError(res.error ?? 'Could not post reply.');
        return;
      }
      setReplyBody('');
      setReplyingToId(null);
    } finally {
      setPostingReply(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (deletingId) return;
    setDeletingId(commentId);
    try {
      await deleteComment(commentId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const canDelete = (comment: CommentRecord) =>
    Boolean(firebaseUser && (comment.authorUid === firebaseUser.uid || isAdmin));

  return (
    <section
      aria-labelledby="comments-heading"
      className="pt-10 border-t-2 border-[#080808] dark:border-[#F8F7EF]/20 space-y-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/55 dark:text-[#F1F56A]">
            Community Notes
          </p>
          <h2
            id="comments-heading"
            className="mt-1 font-display text-2xl sm:text-3xl text-[#080808] dark:text-[#F8F7EF] flex items-center gap-3"
          >
            COMMENTS &amp; REPLIES
            <span className="font-mono text-sm font-semibold px-2 py-0.5 border border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A] text-[#080808] tabular-nums">
              {totalCount}
            </span>
          </h2>
        </div>
      </div>

      {/* Top-Level Composer */}
      {firebaseUser && currentUser ? (
        <form
          onSubmit={handlePostComment}
          className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 space-y-4 editorial-shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F1F56A]">
              Commenting as @{currentUser.username}
            </span>
            <span className="font-mono tabular-nums text-[#080808]/55 dark:text-[#F8F7EF]/55">
              {body.length}/{COMMENT_MAX_LENGTH}
            </span>
          </div>

          <textarea
            id="new-comment-input"
            rows={3}
            maxLength={COMMENT_MAX_LENGTH}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder={`Drop an example, regional twist, or take on “${entry.term}”...`}
            className={editorialInputClass}
            aria-label={`Comment on ${entry.term}`}
          />

          {formError && (
            <p role="alert" className="text-xs font-semibold text-[#C2185B] dark:text-[#E95B9C]">
              {formError}
            </p>
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="md" disabled={posting || !body.trim()}>
              {posting ? 'Posting...' : 'Post comment →'}
            </Button>
          </div>
        </form>
      ) : (
        <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="font-display text-lg text-[#080808] dark:text-[#F1F56A]">
              JOIN THE CONVERSATION.
            </p>
            <p className="mt-1 text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75">
              Sign in with Google to comment, drop your own example, or reply to threads.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => openAuthModal(`Sign in with Google to comment on “${entry.term}”.`)}
          >
            <LogIn className="h-4 w-4" />
            Sign in to comment
          </Button>
        </div>
      )}

      {/* Threaded Comments List */}
      {loading ? (
        <p className="text-sm font-medium text-[#080808]/60 dark:text-[#F8F7EF]/60">
          Loading comments...
        </p>
      ) : threads.length === 0 ? (
        <div className="border border-dashed border-[#080808]/35 dark:border-[#F8F7EF]/25 bg-[#FFFFFF]/60 dark:bg-[#1C1C1C]/60 px-6 py-10 text-center">
          <MessageSquare className="h-6 w-6 mx-auto text-[#080808]/50 dark:text-[#F1F56A]/70" />
          <p className="mt-3 font-display text-lg text-[#080808] dark:text-[#F8F7EF]">
            NO COMMENTS YET.
          </p>
          <p className="mt-1 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">
            Be the first to drop a take or how your circle uses “{entry.term}”.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {threads.map(({ comment, replies }) => {
            const isReplyingHere = replyingToId === comment.id;
            return (
              <div
                key={comment.id}
                className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 space-y-4"
              >
                {/* Parent Comment */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/profile/${comment.authorUsername}`}
                        className="font-bold text-[#080808] dark:text-[#F1F56A] hover:underline underline-offset-4"
                      >
                        @{comment.authorUsername}
                      </Link>
                      {(() => {
                        const authorXp =
                          getXpProfileByUid(comment.authorUid) ??
                          getXpProfileByUsername(comment.authorUsername);
                        return authorXp ? (
                          <RoleBadge
                            level={authorXp.level}
                            title={authorXp.activeRoleTitle}
                            isCustom={Boolean(
                              authorXp.customRoleTitle && authorXp.customRoleUnlocked
                            )}
                          />
                        ) : null;
                      })()}
                      <span aria-hidden="true" className="text-[#080808]/40 dark:text-[#F8F7EF]/40">
                        ·
                      </span>
                      <time
                        dateTime={comment.createdAt}
                        className="font-mono text-[#080808]/55 dark:text-[#F8F7EF]/55"
                      >
                        {formatShortDate(comment.createdAt)}
                      </time>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!firebaseUser || !currentUser) {
                            openAuthModal('Sign in with Google to reply to comments.');
                            return;
                          }
                          setReplyError(null);
                          setReplyBody('');
                          setReplyingToId(isReplyingHere ? null : comment.id);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#080808]/75 hover:text-[#080808] dark:text-[#F8F7EF]/75 dark:hover:text-[#F1F56A] cursor-pointer"
                      >
                        <CornerDownRight className="h-3.5 w-3.5" />
                        {isReplyingHere ? 'Cancel reply' : 'Reply'}
                      </button>

                      {canDelete(comment) &&
                        (confirmDeleteId === comment.id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === comment.id}
                              onClick={() => void handleDelete(comment.id)}
                              className="font-bold text-[#C2185B] dark:text-[#E95B9C] underline underline-offset-2 cursor-pointer"
                            >
                              {deletingId === comment.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="font-semibold text-[#080808]/60 dark:text-[#F8F7EF]/60 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(comment.id)}
                            aria-label="Delete comment"
                            className="inline-flex items-center gap-1 font-semibold text-[#080808]/55 hover:text-[#C2185B] dark:text-[#F8F7EF]/55 dark:hover:text-[#E95B9C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        ))}
                    </div>
                  </div>

                  <p className="text-sm sm:text-base leading-relaxed text-[#080808]/90 dark:text-[#F8F7EF]/90 whitespace-pre-wrap break-words">
                    {comment.body}
                  </p>
                </div>

                {/* Inline Reply Composer */}
                {isReplyingHere && (
                  <form
                    onSubmit={(e) => void handlePostReply(e, comment.id)}
                    className="ml-4 sm:ml-6 pl-4 border-l-2 border-[#E95B9C] space-y-3 pt-1"
                  >
                    <div className="flex items-center justify-between text-xs text-[#080808]/60 dark:text-[#F8F7EF]/60">
                      <span>Replying to @{comment.authorUsername}</span>
                      <span className="font-mono tabular-nums">
                        {replyBody.length}/{COMMENT_MAX_LENGTH}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={COMMENT_MAX_LENGTH}
                      value={replyBody}
                      onChange={(e) => {
                        setReplyBody(e.target.value);
                        if (replyError) setReplyError(null);
                      }}
                      placeholder="Write a reply..."
                      className={editorialInputClass}
                      autoFocus
                    />
                    {replyError && (
                      <p role="alert" className="text-xs font-semibold text-[#C2185B] dark:text-[#E95B9C]">
                        {replyError}
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setReplyingToId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={postingReply || !replyBody.trim()}
                      >
                        {postingReply ? 'Replying...' : 'Post reply'}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Nested Replies */}
                {replies.length > 0 && (
                  <div className="ml-4 sm:ml-6 pl-4 border-l-2 border-[#080808]/30 dark:border-[#F1F56A]/40 space-y-4 pt-1">
                    {replies.map((reply) => (
                      <div key={reply.id} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/profile/${reply.authorUsername}`}
                              className="font-bold text-[#080808] dark:text-[#F1F56A] hover:underline underline-offset-4"
                            >
                              @{reply.authorUsername}
                            </Link>
                            {(() => {
                              const replyXp =
                                getXpProfileByUid(reply.authorUid) ??
                                getXpProfileByUsername(reply.authorUsername);
                              return replyXp ? (
                                <RoleBadge
                                  level={replyXp.level}
                                  title={replyXp.activeRoleTitle}
                                  isCustom={Boolean(
                                    replyXp.customRoleTitle && replyXp.customRoleUnlocked
                                  )}
                                />
                              ) : null;
                            })()}
                            <span aria-hidden="true" className="text-[#080808]/40 dark:text-[#F8F7EF]/40">
                              ·
                            </span>
                            <time
                              dateTime={reply.createdAt}
                              className="font-mono text-[#080808]/55 dark:text-[#F8F7EF]/55"
                            >
                              {formatShortDate(reply.createdAt)}
                            </time>
                          </div>

                          {canDelete(reply) &&
                            (confirmDeleteId === reply.id ? (
                              <span className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={deletingId === reply.id}
                                  onClick={() => void handleDelete(reply.id)}
                                  className="font-bold text-[#C2185B] dark:text-[#E95B9C] underline underline-offset-2 cursor-pointer"
                                >
                                  {deletingId === reply.id ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="font-semibold text-[#080808]/60 dark:text-[#F8F7EF]/60 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(reply.id)}
                                aria-label="Delete reply"
                                className="inline-flex items-center gap-1 font-semibold text-[#080808]/55 hover:text-[#C2185B] dark:text-[#F8F7EF]/55 dark:hover:text-[#E95B9C] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            ))}
                        </div>
                        <p className="text-sm leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85 whitespace-pre-wrap break-words">
                          {reply.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
