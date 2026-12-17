import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Flag,
  ImagePlus,
  Link2,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button, LinkButton } from '../components/Button';
import { CommentsSection } from '../components/CommentsSection';
import { EditorialImage } from '../components/EditorialImage';
import { EditorialModal } from '../components/EditorialModal';
import { editorialInputClass, FormField } from '../components/FormField';
import { RoleBadge } from '../components/RoleBadge';
import { SlangCard } from '../components/SlangCard';
import { HandUnderline } from '../components/Stickers';
import { VoteControls } from '../components/VoteControls';
import { useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { uploadImageFile } from '../lib/imageUpload';
import { formatShortDate, getRelatedSlang, isValidEditorialImageUrl } from '../lib/slangLogic';
import { RAISE_MILESTONE_THRESHOLD } from '../lib/xpLogic';

const REPORT_REASONS = [
  'Harassment, hate speech, or slur',
  'Duplicate of an existing term',
  'Spam or nonsensical definition',
  'Inappropriate or uncredited image',
  'Targets a private individual',
];

export function SlangDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const {
    entries,
    firebaseUser,
    currentUser,
    isAdmin,
    savedSlangIds,
    toggleSaveSlang,
    openAuthModal,
    getSlangBySlug,
    resolveSlangBySlug,
    fetchCloudSlangByCategory,
    reportSlang,
    hasReportedSlang,
    updateSlangImage,
    deleteSlangEntry,
  } = useSlang();
  const {
    recordSlangShare,
    getXpProfileByUid,
    getXpProfileByUsername,
    ensureXpProfilesLoaded,
  } = useXp();

  const cachedEntry = getSlangBySlug(slug);
  const [resolvingSlug, setResolvingSlug] = useState(Boolean(slug && !cachedEntry));

  useEffect(() => {
    let cancelled = false;
    if (!slug || cachedEntry) {
      setResolvingSlug(false);
      return;
    }
    setResolvingSlug(true);
    void resolveSlangBySlug(slug).finally(() => {
      if (!cancelled) {
        setResolvingSlug(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug, cachedEntry, resolveSlangBySlug]);

  const entry = cachedEntry;
  const entryId = entry?.id;
  const entryCategory = entry?.category;
  const entryCreatorUid = entry?.creatorUid;

  useEffect(() => {
    if (!entryId || !entryCategory) return;
    void fetchCloudSlangByCategory(entryCategory, 4);
  }, [entryId, entryCategory, fetchCloudSlangByCategory]);

  useEffect(() => {
    if (!entryCreatorUid) return;
    void ensureXpProfilesLoaded([entryCreatorUid]);
  }, [entryCreatorUid, ensureXpProfilesLoaded]);

  const creatorXp = entry
    ? getXpProfileByUid(entry.creatorUid) ?? getXpProfileByUsername(entry.creatorUsername)
    : null;

  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editImageCaption, setEditImageCaption] = useState('');
  const [editImageError, setEditImageError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [uploadedReady, setUploadedReady] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingEntry, setDeletingEntry] = useState(false);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  const relatedEntries = useMemo(() => {
    if (!entry) return [];
    return getRelatedSlang(entry, entries, 3);
  }, [entry, entries]);

  if (!entry && resolvingSlug) {
    return (
      <div className="min-h-[70vh] bg-[#F8F7EF] dark:bg-[#101010] flex items-center justify-center">
        <p className="font-display text-2xl text-[#080808] dark:text-[#F1F56A]">
          LOADING WORD...
        </p>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="min-h-[70vh] bg-[#F8F7EF] dark:bg-[#101010] flex items-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 py-20 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#E95B9C]">
            404 / Word Not Found
          </p>
          <h1 className="mt-3 font-display text-4xl sm:text-6xl text-[#080808] dark:text-[#F8F7EF]">
            THAT WORD ISN’T IN THE ARCHIVE YET.
          </h1>
          <p className="mt-4 text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
            It might have been mistyped — or maybe you’re the first person to put it on Slangur.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <LinkButton to="/explore" variant="secondary">
              Back to Explore
            </LinkButton>
            <LinkButton to={`/submit?term=${encodeURIComponent(slug.replace(/-/g, ' '))}`} variant="primary">
              Define this word +
            </LinkButton>
          </div>
        </div>
      </div>
    );
  }

  const alreadyReported = hasReportedSlang(entry.id) || reportSubmitted;

  const handleShare = async () => {
    const url = window.location.href;
    let sharedSuccessfully = false;

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${entry.term} — slangur.`,
          text: `"${entry.term}": ${entry.definition}`,
          url,
        });
        sharedSuccessfully = true;
      } catch (err) {
        // If user cancelled the native share sheet, do not award share XP
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (!sharedSuccessfully) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        }
      } catch {
        // Clipboard API may be restricted in sandboxed frames; share action still succeeded
      }
      sharedSuccessfully = true;
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 2600);

    if (sharedSuccessfully && firebaseUser && currentUser) {
      const res = await recordSlangShare(entry);
      if (res.sharerAwarded) {
        setShareNote('+5 XP earned for sharing!');
        window.setTimeout(() => setShareNote(null), 3500);
      }
    }
  };

  const handleOpenReport = () => {
    if (!firebaseUser || !currentUser) {
      openAuthModal('Sign in with Google to report submissions.');
      return;
    }
    setReportSubmitted(false);
    setReportOpen(true);
  };

  const isEntryCreator = Boolean(
    entry.isCloud && firebaseUser && entry.creatorUid && entry.creatorUid === firebaseUser.uid
  );
  const canDeleteEntry = Boolean(entry.isCloud && (isEntryCreator || isAdmin));

  const handleOpenImageModal = () => {
    setEditImageUrl(entry.imageUrl ?? '');
    setEditImageCaption(entry.imageCaption ?? '');
    setEditImageError('');
    setUploadedReady(false);
    setImageModalOpen(true);
  };

  const handleEditImageFile = async (file: File | undefined) => {
    if (!file) return;
    setEditImageError('');
    setUploadedReady(false);
    setUploadingImage(true);
    try {
      const res = await uploadImageFile(file);
      if (!res.ok) {
        setEditImageError(res.error);
        return;
      }
      setEditImageUrl(res.url);
      setUploadedReady(true);
    } finally {
      setUploadingImage(false);
      if (imageFileInputRef.current) imageFileInputRef.current.value = '';
    }
  };

  const handleSaveEntryImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingImage || uploadingImage) return;
    if (editImageError) return;

    const cleaned = editImageUrl.trim();
    if (!cleaned && !entry.imageUrl) {
      setEditImageError('Upload a photo from your device or paste an https:// image link first.');
      return;
    }
    if (cleaned && !isValidEditorialImageUrl(cleaned)) {
      setEditImageError('Upload an image from your device, paste a valid https:// URL, or remove it.');
      return;
    }

    setSavingImage(true);
    setEditImageError('');
    try {
      const res = await updateSlangImage(entry.id, cleaned || null, editImageCaption);
      if (!res.ok) {
        setEditImageError(res.error ?? 'Could not update image.');
        return;
      }
      setImageModalOpen(false);
    } finally {
      setSavingImage(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (deletingEntry || !canDeleteEntry) return;
    setDeletingEntry(true);
    try {
      const deleted = await deleteSlangEntry(entry.id);
      if (deleted) {
        navigate('/explore', { replace: true });
      }
    } finally {
      setDeletingEntry(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportSubmitting) return;
    setReportSubmitting(true);
    try {
      const ok = await reportSlang(entry.id, reportReason, reportDetails);
      if (ok) {
        setReportSubmitted(true);
        setReportDetails('');
      }
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <article className="bg-[#F8F7EF] dark:bg-[#101010]">
      {/* Editorial Article Masthead */}
      <header className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#1C1C1C]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-12 sm:pb-16">
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#080808]/80 hover:text-[#080808] dark:text-[#F8F7EF]/80 dark:hover:text-[#F1F56A] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Explore
          </Link>

          <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:text-sm font-bold text-[#080808]/75 dark:text-[#F8F7EF]/70">
            <span>{entry.category}</span>
            <span aria-hidden="true">/</span>
            <Link
              to={`/profile/${entry.creatorUsername}`}
              className="hover:underline underline-offset-4 text-[#080808] dark:text-[#F1F56A]"
            >
              @{entry.creatorUsername}
            </Link>
            {creatorXp && (
              <RoleBadge
                level={creatorXp.level}
                title={creatorXp.activeRoleTitle}
                isCustom={Boolean(creatorXp.customRoleTitle && creatorXp.customRoleUnlocked)}
              />
            )}
            <span aria-hidden="true">·</span>
            <time dateTime={entry.createdAt} className="font-mono text-xs">
              {formatShortDate(entry.createdAt)}
            </time>
          </div>

          <h1 className="mt-4 font-display text-5xl sm:text-7xl lg:text-[5.5rem] leading-[0.92] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF] uppercase break-words">
            {entry.term}
          </h1>

          <div className="mt-3 w-40">
            <HandUnderline color="#E95B9C" />
          </div>

          {/* Prominent Raise Bar + Utility Actions */}
          <div className="mt-9 flex flex-wrap items-center justify-between gap-4">
            <VoteControls
              slangId={entry.id}
              term={entry.term}
              score={entry.score}
              variant="prominent"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <LinkButton
                to={`/studio/${entry.slug}`}
                variant="primary"
                size="md"
                data-testid="detail-create-card-btn"
              >
                <Sparkles className="h-4 w-4" />
                Create Card
              </LinkButton>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleShare}
                aria-live="polite"
              >
                {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                {copied ? 'Shared!' : 'Share'}
              </Button>
              <Button
                type="button"
                variant={savedSlangIds[entry.id] ? 'primary' : 'secondary'}
                size="md"
                onClick={() => void toggleSaveSlang(entry)}
                aria-pressed={Boolean(savedSlangIds[entry.id])}
              >
                <Bookmark
                  className="h-4 w-4"
                  fill={savedSlangIds[entry.id] ? 'currentColor' : 'none'}
                />
                {savedSlangIds[entry.id] ? 'Saved' : 'Save'}
              </Button>
              {shareNote && (
                <span className="border border-[#080808] bg-[#A6DDAA] px-2.5 py-1.5 font-mono text-xs font-bold text-[#080808]">
                  {shareNote}
                </span>
              )}

              {canDeleteEntry && (
                confirmDeleteOpen ? (
                  <div className="inline-flex items-center gap-1.5 border-2 border-[#080808] dark:border-[#E95B9C] bg-[#FFFFFF] dark:bg-[#1C1C1C] px-2.5 py-1.5">
                    <button
                      type="button"
                      disabled={deletingEntry}
                      onClick={() => void handleDeleteEntry()}
                      className="px-2.5 py-1 text-xs font-bold bg-[#E95B9C] text-[#080808] hover:bg-[#080808] hover:text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {deletingEntry ? 'Deleting...' : 'Confirm delete'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingEntry}
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="px-2 py-1 text-xs font-semibold text-[#080808] dark:text-[#F8F7EF] hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    aria-label={`Delete ${entry.term}`}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold border border-[#080808]/40 dark:border-[#F8F7EF]/30 text-[#080808] hover:border-[#E95B9C] hover:bg-[#E95B9C] hover:text-[#080808] dark:text-[#F8F7EF] dark:hover:border-[#E95B9C] dark:hover:bg-[#E95B9C] dark:hover:text-[#080808] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )
              )}

              <button
                type="button"
                onClick={handleOpenReport}
                aria-label={`Report ${entry.term}`}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold border border-[#080808]/40 dark:border-[#F8F7EF]/30 text-[#080808]/80 hover:border-[#080808] hover:text-[#080808] dark:text-[#F8F7EF]/75 dark:hover:border-[#E95B9C] dark:hover:text-[#E95B9C] transition-colors cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                {alreadyReported ? 'Reported' : 'Report'}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Editorial Article Body */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          <div className="lg:col-span-8 space-y-10">
            {/* Definition Block */}
            <section aria-labelledby="definition-heading">
              <h2
                id="definition-heading"
                className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/55 dark:text-[#F1F56A]"
              >
                Definition
              </h2>
              <p className="mt-4 text-xl sm:text-2xl lg:text-[1.7rem] leading-snug font-medium text-[#080808] dark:text-[#F8F7EF]">
                {entry.definition}
              </p>
            </section>

            {/* Example Sentence Pull-Quote */}
            {entry.example && (
              <section
                aria-labelledby="example-heading"
                className="py-8 border-y-2 border-[#080808] dark:border-[#F8F7EF]/20"
              >
                <h2
                  id="example-heading"
                  className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/55 dark:text-[#8CCBFA]"
                >
                  Used in a sentence
                </h2>
                <blockquote className="mt-4 text-lg sm:text-2xl italic leading-relaxed text-[#080808]/90 dark:text-[#F8F7EF]/90">
                  “{entry.example}”
                </blockquote>
              </section>
            )}

            {/* Optional Single Editorial Image */}
            {entry.imageUrl ? (
              <figure className="space-y-3">
                <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 editorial-shadow-sm overflow-hidden">
                  <EditorialImage
                    src={entry.imageUrl}
                    alt={`Visual illustration for ${entry.term}`}
                    fallbackLabel={entry.term}
                    accent={entry.accentColor}
                    className="aspect-[4/3] w-full"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {entry.imageCaption ? (
                    <figcaption className="text-xs sm:text-sm italic text-[#080808]/65 dark:text-[#F8F7EF]/65">
                      {entry.imageCaption}
                    </figcaption>
                  ) : (
                    <span />
                  )}
                  {isEntryCreator && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleOpenImageModal}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Change image
                    </Button>
                  )}
                </div>
              </figure>
            ) : (
              isEntryCreator && (
                <div className="border-2 border-dashed border-[#080808]/40 dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[#080808] dark:text-[#F8F7EF]">
                      No image attached to this entry yet.
                    </p>
                    <p className="mt-0.5 text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65">
                      Upload a photo from your device or paste an image link to showcase this word.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleOpenImageModal}
                  >
                    <ImagePlus className="h-4 w-4" />
                    Add image
                  </Button>
                </div>
              )
            )}

            {/* Live Comments & Threaded Replies */}
            <CommentsSection entry={entry} />
          </div>

          {/* Editorial Margin Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 space-y-5">
              <h2 className="font-display text-lg text-[#080808] dark:text-[#F8F7EF]">
                ENTRY NOTES
              </h2>
              <dl className="divide-y divide-[#080808]/15 dark:divide-[#F8F7EF]/15 text-sm">
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-[#080808]/60 dark:text-[#F8F7EF]/60">Category</dt>
                  <dd className="font-semibold text-[#080808] dark:text-[#F8F7EF]">
                    <Link
                      to={`/explore?category=${encodeURIComponent(entry.category)}`}
                      className="hover:underline underline-offset-4"
                    >
                      {entry.category}
                    </Link>
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-[#080808]/60 dark:text-[#F8F7EF]/60">Coined by</dt>
                  <dd className="font-semibold text-[#080808] dark:text-[#F1F56A]">
                    <Link
                      to={`/profile/${entry.creatorUsername}`}
                      className="hover:underline underline-offset-4"
                    >
                      @{entry.creatorUsername}
                    </Link>
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-[#080808]/60 dark:text-[#F8F7EF]/60">Published</dt>
                  <dd className="font-mono text-xs font-semibold text-[#080808] dark:text-[#F8F7EF]">
                    {formatShortDate(entry.createdAt)}
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-[#080808]/60 dark:text-[#F8F7EF]/60">Share URL</dt>
                  <dd className="font-mono text-xs text-[#080808]/80 dark:text-[#F8F7EF]/80 truncate max-w-[160px]">
                    /slang/{entry.slug}
                  </dd>
                </div>
                {entry.isCloud && (
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[#080808]/60 dark:text-[#F8F7EF]/60">10-Raise Bonus</dt>
                    <dd className="font-mono text-xs font-bold text-[#080808] dark:text-[#F1F56A]">
                      {Math.min(entry.uniqueRaisesCount ?? 0, RAISE_MILESTONE_THRESHOLD)}/
                      {RAISE_MILESTONE_THRESHOLD} unique
                      {(entry.uniqueRaisesCount ?? 0) >= RAISE_MILESTONE_THRESHOLD ? ' · +20 XP' : ''}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="pt-2 space-y-2.5">
                {isEntryCreator && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={handleOpenImageModal}
                  >
                    <ImagePlus className="h-4 w-4" />
                    {entry.imageUrl ? 'Update image' : 'Add image'}
                  </Button>
                )}
                {canDeleteEntry && (
                  confirmDeleteOpen ? (
                    <div className="border-2 border-[#E95B9C] bg-[#E95B9C]/10 p-3 space-y-2">
                      <p className="text-xs font-bold text-[#080808] dark:text-[#F8F7EF]">
                        Permanently delete “{entry.term}”?
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="accent"
                          size="sm"
                          disabled={deletingEntry}
                          onClick={() => void handleDeleteEntry()}
                          className="flex-1"
                        >
                          {deletingEntry ? 'Deleting...' : 'Confirm delete'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={deletingEntry}
                          onClick={() => setConfirmDeleteOpen(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setConfirmDeleteOpen(true)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete slang
                    </Button>
                  )
                )}
                <LinkButton
                  to={`/studio/${entry.slug}`}
                  variant="secondary"
                  size="sm"
                  className="w-full"
                >
                  <Sparkles className="h-4 w-4" />
                  Design Share Card
                </LinkButton>
                <LinkButton to="/submit" variant="primary" size="sm" className="w-full">
                  Submit a new word +
                </LinkButton>
              </div>
            </div>
          </aside>
        </div>

        {/* Related Slang Terms */}
        {relatedEntries.length > 0 && (
          <section className="mt-16 pt-12 border-t-2 border-[#080808] dark:border-[#F8F7EF]/20">
            <div className="flex items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F1F56A]">
                  Keep Reading
                </p>
                <h2 className="mt-1 font-display text-3xl sm:text-4xl text-[#080808] dark:text-[#F8F7EF]">
                  RELATED SLANG.
                </h2>
              </div>
              <Link
                to="/explore"
                className="text-sm font-bold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4"
              >
                Explore all
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {relatedEntries.map((item) => (
                <SlangCard key={item.id} entry={item} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Report Modal */}
      <EditorialModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="REPORT SUBMISSION."
        subtitle={`Flag “${entry.term}” for review against our community guidelines.`}
      >
        {reportSubmitted ? (
          <div className="space-y-4">
            <p className="font-display text-xl text-[#080808] dark:text-[#F1F56A]">
              REPORT RECEIVED.
            </p>
            <p className="text-sm leading-relaxed text-[#080808]/80 dark:text-[#F8F7EF]/80">
              Thanks for looking out for Slangur. Your report on “{entry.term}” has been logged for
              moderation review.
            </p>
            <Button variant="primary" onClick={() => setReportOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleReportSubmit} className="space-y-5">
            <FormField id="report-reason" label="Why are you reporting this?" required>
              <select
                id="report-reason"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className={editorialInputClass}
              >
                {REPORT_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="report-details"
              label="Extra context"
              optionalHint="Optional"
              charCount={reportDetails.length}
              maxLength={240}
            >
              <textarea
                id="report-details"
                rows={3}
                maxLength={240}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share any context that helps reviewers..."
                className={editorialInputClass}
              />
            </FormField>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={reportSubmitting}>
                {reportSubmitting ? 'Submitting...' : 'Submit report'}
              </Button>
            </div>
          </form>
        )}
      </EditorialModal>
      {/* Creator Image Editor Modal */}
      <EditorialModal
        open={imageModalOpen}
        onClose={() => setImageModalOpen(false)}
        title={entry.imageUrl ? 'UPDATE IMAGE.' : 'ADD AN IMAGE.'}
        subtitle={`Attach an editorial visual to “${entry.term}”.`}
      >
        <form onSubmit={handleSaveEntryImage} className="space-y-5">
          <input
            id="detail-slang-file-input"
            ref={imageFileInputRef}
            type="file"
            accept="image/*"
            disabled={uploadingImage}
            onChange={(e) => void handleEditImageFile(e.target.files?.[0])}
            className="sr-only"
          />

          <div className="flex flex-col sm:flex-row gap-2.5">
            <label
              htmlFor="detail-slang-file-input"
              className={`inline-flex items-center justify-center gap-2 font-semibold tracking-tight whitespace-nowrap rounded-[2px] border-2 border-[#080808] bg-[#080808] text-[#FFFFFF] hover:bg-[#E95B9C] hover:text-[#080808] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A] dark:hover:bg-[#E95B9C] dark:hover:border-[#E95B9C] px-5 py-2.5 text-sm min-h-[42px] transition-colors duration-150 ${
                uploadingImage ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
              }`}
            >
              <Upload className="h-4 w-4" />
              {uploadingImage ? 'Uploading...' : 'Upload from device'}
            </label>

            <div className="relative flex-1 flex items-center">
              <Link2 className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#080808]/50 dark:text-[#F8F7EF]/50" />
              <input
                id="edit-entry-image-url"
                type="text"
                value={editImageUrl}
                onChange={(e) => {
                  setEditImageUrl(e.target.value);
                  setUploadedReady(false);
                  if (editImageError) setEditImageError('');
                }}
                placeholder="Or paste an https:// image link"
                className={`${editorialInputClass} pl-10`}
              />
            </div>
          </div>

          {editImageError && (
            <p
              role="alert"
              className="border-2 border-[#E95B9C] bg-[#E95B9C]/10 px-3 py-2 text-xs font-semibold text-[#C2185B] dark:text-[#E95B9C]"
            >
              {editImageError}
            </p>
          )}

          {uploadedReady && !editImageError && (
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#080808] dark:text-[#A6DDAA]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Image uploaded — click “Save image” below to publish it to “{entry.term}”.
            </p>
          )}

          {isValidEditorialImageUrl(editImageUrl) && (
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/30 bg-[#F8F7EF] dark:bg-[#252525] p-3 space-y-2.5">
              <img
                src={editImageUrl.trim()}
                alt={`Preview for ${entry.term}`}
                className="w-full max-h-56 object-cover border border-[#080808]/15"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditImageUrl('');
                    setEditImageError('');
                    setUploadedReady(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#080808] dark:border-[#F8F7EF]/35 text-[#080808] dark:text-[#F8F7EF] hover:bg-[#E95B9C] hover:text-[#080808] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove image
                </button>
              </div>
            </div>
          )}

          <FormField
            id="edit-entry-image-caption"
            label="Caption"
            optionalHint="Optional"
            charCount={editImageCaption.length}
            maxLength={140}
          >
            <input
              id="edit-entry-image-caption"
              type="text"
              maxLength={140}
              value={editImageCaption}
              onChange={(e) => setEditImageCaption(e.target.value)}
              placeholder="Short caption or photo credit..."
              className={editorialInputClass}
            />
          </FormField>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
            <Button type="button" variant="secondary" onClick={() => setImageModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingImage || uploadingImage}>
              {savingImage ? 'Saving...' : 'Save image'}
            </Button>
          </div>
        </form>
      </EditorialModal>
    </article>
  );
}
