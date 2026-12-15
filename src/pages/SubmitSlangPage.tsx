import React, { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ImagePlus, Link2, LogIn, Sparkles, Trash2, Upload } from 'lucide-react';
import { Button, LinkButton } from '../components/Button';
import { editorialInputClass, FormField } from '../components/FormField';
import { HandUnderline } from '../components/Stickers';
import { useSlang } from '../context/SlangContext';
import { HERO_EDITORIAL_IMAGE } from '../data/seedData';
import { uploadImageFile } from '../lib/imageUpload';
import {
  DEFINITION_MAX_LENGTH,
  EXAMPLE_MAX_LENGTH,
  isValidEditorialImageUrl,
  TERM_MAX_LENGTH,
} from '../lib/slangLogic';
import { SLANG_CATEGORIES, SlangCategory, SlangEntry, ValidationResult } from '../types/slang';

const CURATED_FRAMES = [
  {
    label: 'Dreamy Pop',
    url: '/src/assets/images/slang_delulu_editorial_1797158395617.jpg',
  },
  {
    label: 'Late-Night Lore',
    url: '/src/assets/images/slang_lore_editorial_1797158394827.jpg',
  },
  {
    label: 'Cooked Drama',
    url: '/src/assets/images/slang_cooked_editorial_1797158396256.jpg',
  },
  {
    label: 'Rooftop Crew',
    url: HERO_EDITORIAL_IMAGE,
  },
];

export function SubmitSlangPage() {
  const { submitSlang, currentUser, firebaseUser, openAuthModal } = useSlang();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [term, setTerm] = useState(searchParams.get('term') ?? '');
  const [definition, setDefinition] = useState('');
  const [example, setExample] = useState('');
  const [category, setCategory] = useState<SlangCategory | ''>('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imageError, setImageError] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [errors, setErrors] = useState<ValidationResult['errors']>({});
  const [duplicateSlug, setDuplicateSlug] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [publishedEntry, setPublishedEntry] = useState<SlangEntry | null>(null);
  const [publishedXpAwarded, setPublishedXpAwarded] = useState<number>(0);

  const trimmedImage = imageUrl.trim();
  const hasValidImage = isValidEditorialImageUrl(trimmedImage);

  const handleImageInputChange = (val: string) => {
    setImageUrl(val);
    const cleaned = val.trim();
    if (!cleaned) {
      setImageError('');
      return;
    }
    if (!isValidEditorialImageUrl(cleaned)) {
      setImageError(
        'Upload an image from your device, paste a valid https:// URL, or pick an editorial frame below.'
      );
    } else {
      setImageError('');
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!firebaseUser) {
      openAuthModal('Sign in with Google to upload an image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setImageError('');
    setUploadingImage(true);
    try {
      const result = await uploadImageFile(file);
      if (!result.ok) {
        setImageError(result.error);
        return;
      }
      setImageUrl(result.url);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = () => {
    setImageUrl('');
    setImageError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadingImage) return;

    if (!firebaseUser || !currentUser) {
      openAuthModal('Sign in with Google to publish your slang word to Slangur.');
      return;
    }

    if (imageError) {
      return;
    }

    if (trimmedImage && !hasValidImage) {
      setImageError('Upload an image, paste a valid https:// URL, or clear the field.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitSlang({
        term,
        definition,
        example,
        category,
        imageUrl: hasValidImage ? trimmedImage : undefined,
      });

      if (!result.validation.valid || !result.entry) {
        setErrors(result.validation.errors);
        setDuplicateSlug(result.validation.duplicateSlug);
        return;
      }

      setErrors({});
      setDuplicateSlug(undefined);
      setPublishedEntry(result.entry);
      setPublishedXpAwarded(result.xpAwarded ?? 0);
    } catch {
      setErrors({
        general: 'Could not publish right now. Please refresh and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForAnother = () => {
    setTerm('');
    setDefinition('');
    setExample('');
    setCategory('');
    handleRemoveImage();
    setErrors({});
    setDuplicateSlug(undefined);
    setPublishedEntry(null);
    setPublishedXpAwarded(0);
  };

  if (publishedEntry) {
    return (
      <section className="min-h-[75vh] bg-[#F1F56A] dark:bg-[#101010] flex items-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24 w-full">
          <div className="border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-8 sm:p-12 editorial-shadow">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#080808] dark:text-[#F1F56A]">
                <CheckCircle2 className="h-4 w-4 text-[#E95B9C]" />
                Published Live
              </div>
              {publishedXpAwarded > 0 && (
                <span className="border-2 border-[#080808] bg-[#A6DDAA] px-2.5 py-0.5 font-mono text-xs font-bold text-[#080808]">
                  +{publishedXpAwarded} XP EARNED
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-4xl sm:text-6xl leading-[0.94] tracking-tight text-[#080808] dark:text-[#F8F7EF]">
              YOUR WORD IS OUT THERE.
            </h1>

            <p className="mt-4 text-base sm:text-lg text-[#080808]/80 dark:text-[#F8F7EF]/80">
              <span className="font-display uppercase text-[#080808] dark:text-[#F1F56A]">
                {publishedEntry.term}
              </span>{' '}
              is now live in <span className="font-semibold">{publishedEntry.category}</span> under{' '}
              <span className="font-semibold">@{publishedEntry.creatorUsername}</span>. Let the
              community raise it.
            </p>

            {publishedEntry.imageUrl && (
              <div className="mt-6 border-2 border-[#080808] dark:border-[#F8F7EF]/30 overflow-hidden bg-[#F8F7EF] dark:bg-[#252525]">
                <img
                  src={publishedEntry.imageUrl}
                  alt={`Published visual for ${publishedEntry.term}`}
                  className="w-full max-h-72 object-cover"
                />
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <LinkButton to={`/studio/${publishedEntry.slug}`} variant="primary" size="lg">
                <Sparkles className="h-4 w-4" />
                DESIGN SHARE CARD
              </LinkButton>

              <LinkButton to={`/slang/${publishedEntry.slug}`} variant="secondary" size="lg">
                View your slang
                <ArrowRight className="h-4 w-4" />
              </LinkButton>

              <Button type="button" variant="outline" size="lg" onClick={handleResetForAnother}>
                Submit another word
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#F8F7EF] dark:bg-[#101010]">
      {/* Page Masthead */}
      <section className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#1C1C1C]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#080808]/70 dark:text-[#F1F56A]">
            {currentUser
              ? `Open Submission Desk · Publishing as @${currentUser.username}`
              : 'Open Submission Desk · Sign in with Google to publish live'}
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-6xl leading-[0.94] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF] [text-wrap:balance]">
            MAKE UP A WORD. MAKE IT REAL.
          </h1>
          <div className="mt-2 w-40">
            <HandUnderline color="#E95B9C" />
          </div>
          <p className="mt-4 max-w-xl text-base sm:text-lg font-medium text-[#080808]/80 dark:text-[#F8F7EF]/80">
            Every new expression starts somewhere. Yours could be next.
          </p>
        </div>
      </section>

      {/* Form Container */}
      <section className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        {!currentUser && (
          <div className="mb-8 border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 editorial-shadow-sm">
            <div>
              <p className="font-display text-lg text-[#080808] dark:text-[#F1F56A]">
                DRAFT NOW, SIGN IN TO PUBLISH.
              </p>
              <p className="mt-1 text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75">
                You can write your entry right here. Sign in with Google to attach your @username
                and publish it live to the Slangur archive.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => openAuthModal('Sign in with Google to publish your slang word.')}
            >
              <LogIn className="h-4 w-4" />
              Sign in with Google
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="lg:col-span-8 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 sm:p-9 space-y-7 editorial-shadow-sm"
          >
            {errors.general && (
              <p
                role="alert"
                className="border border-[#E95B9C] bg-[#E95B9C]/10 px-4 py-3 text-sm font-semibold text-[#C2185B] dark:text-[#E95B9C]"
              >
                {errors.general}
              </p>
            )}

            {/* 1. Slang term */}
            <FormField
              id="slang-term-input"
              label="Slang term"
              required
              charCount={term.length}
              maxLength={TERM_MAX_LENGTH}
              error={errors.term}
              helper={
                duplicateSlug ? undefined : 'Keep it punchy — up to 40 characters.'
              }
            >
              <input
                id="slang-term-input"
                type="text"
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  if (errors.term) {
                    setErrors((prev) => ({ ...prev, term: undefined }));
                    setDuplicateSlug(undefined);
                  }
                }}
                placeholder="e.g. Chronically Online, Side Quest, Ate..."
                className={editorialInputClass}
                aria-invalid={Boolean(errors.term)}
              />
              {duplicateSlug && (
                <p className="mt-2 text-xs font-semibold">
                  <Link
                    to={`/slang/${duplicateSlug}`}
                    className="text-[#080808] dark:text-[#F1F56A] underline underline-offset-4"
                  >
                    Open the existing entry instead →
                  </Link>
                </p>
              )}
            </FormField>

            {/* 2. Definition */}
            <FormField
              id="slang-definition-input"
              label="Definition"
              required
              charCount={definition.length}
              maxLength={DEFINITION_MAX_LENGTH}
              error={errors.definition}
              helper="Explain what it means in plain, sharp language."
            >
              <textarea
                id="slang-definition-input"
                rows={4}
                value={definition}
                onChange={(e) => {
                  setDefinition(e.target.value);
                  if (errors.definition) {
                    setErrors((prev) => ({ ...prev, definition: undefined }));
                  }
                }}
                placeholder="What does it mean and when do people say it?"
                className={editorialInputClass}
                aria-invalid={Boolean(errors.definition)}
              />
            </FormField>

            {/* 3. Example sentence */}
            <FormField
              id="slang-example-input"
              label="Example sentence"
              optionalHint="Optional"
              charCount={example.length}
              maxLength={EXAMPLE_MAX_LENGTH}
              error={errors.example}
              helper="Show how someone would drop it in a real group chat or conversation."
            >
              <textarea
                id="slang-example-input"
                rows={2}
                value={example}
                onChange={(e) => {
                  setExample(e.target.value);
                  if (errors.example) {
                    setErrors((prev) => ({ ...prev, example: undefined }));
                  }
                }}
                placeholder="e.g. I’m delulu enough to think I’ll finish the entire assignment tonight."
                className={editorialInputClass}
                aria-invalid={Boolean(errors.example)}
              />
            </FormField>

            {/* 4. Category */}
            <FormField
              id="slang-category-select"
              label="Category"
              required
              error={errors.category}
            >
              <select
                id="slang-category-select"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as SlangCategory | '');
                  if (errors.category) {
                    setErrors((prev) => ({ ...prev, category: undefined }));
                  }
                }}
                className={editorialInputClass}
                aria-invalid={Boolean(errors.category)}
              >
                <option value="">Select a culture category...</option>
                {SLANG_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </FormField>

            {/* 5. Optional single editorial image (Direct Upload, URL, or Curated Frame) */}
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <label
                  htmlFor="slang-image-url"
                  className="block text-sm font-bold tracking-tight text-[#080808] dark:text-[#F8F7EF]"
                >
                  Editorial visual{' '}
                  <span className="ml-1 text-xs font-normal text-[#080808]/55 dark:text-[#F8F7EF]/55">
                    (Optional · Max 1 image)
                  </span>
                </label>
              </div>

              <input
                id="submit-slang-file-input"
                ref={fileInputRef}
                type="file"
                accept="image/*"
                disabled={uploadingImage}
                onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                className="sr-only"
              />

              <div className="flex flex-col sm:flex-row gap-2.5">
                {firebaseUser ? (
                  <label
                    htmlFor="submit-slang-file-input"
                    className={`inline-flex items-center justify-center gap-2 font-semibold tracking-tight whitespace-nowrap rounded-[2px] border-2 border-[#080808] dark:border-[#F8F7EF]/40 bg-[#FFFFFF] text-[#080808] hover:bg-[#080808] hover:text-[#FFFFFF] dark:bg-[#252525] dark:text-[#F8F7EF] dark:hover:bg-[#F1F56A] dark:hover:text-[#080808] px-5 py-2.5 text-sm min-h-[42px] transition-colors duration-150 ${
                      uploadingImage ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <Upload className="h-4 w-4" />
                    {uploadingImage ? 'Uploading image...' : 'Upload from device'}
                  </label>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() =>
                      openAuthModal('Sign in with Google to upload an image from your device.')
                    }
                  >
                    <Upload className="h-4 w-4" />
                    Upload from device
                  </Button>
                )}

                <div className="relative flex-1 flex items-center">
                  <Link2 className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#080808]/50 dark:text-[#F8F7EF]/50" />
                  <input
                    id="slang-image-url"
                    type="text"
                    value={imageUrl}
                    onChange={(e) => handleImageInputChange(e.target.value)}
                    placeholder="Or paste an https:// image link"
                    className={`${editorialInputClass} pl-10`}
                    aria-invalid={Boolean(imageError)}
                  />
                </div>
              </div>

              <p className="text-xs text-[#080808]/60 dark:text-[#F8F7EF]/60">
                PNG, JPG, WebP, or GIF — large photos are automatically optimized and hosted on
                Slangur.
              </p>

              {imageError && (
                <div
                  role="alert"
                  className="border-2 border-[#E95B9C] bg-[#E95B9C]/10 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <p className="text-xs sm:text-sm font-semibold text-[#C2185B] dark:text-[#E95B9C]">
                    {imageError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setImageError('')}
                    className="text-xs font-bold underline underline-offset-4 text-[#080808] dark:text-[#F8F7EF] shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {hasValidImage && (
                <div className="border-2 border-[#080808] dark:border-[#F1F56A] bg-[#F8F7EF] dark:bg-[#252525] p-4 space-y-3">
                  <div className="overflow-hidden border border-[#080808]/20 dark:border-[#F8F7EF]/20 max-h-64">
                    <img
                      src={trimmedImage}
                      alt="Preview of attached slang image"
                      className="w-full h-56 object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#080808] dark:text-[#F1F56A] truncate">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#080808] dark:text-[#A6DDAA]" />
                      Image attached and ready to publish
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#080808] dark:border-[#F8F7EF]/35 text-[#080808] dark:text-[#F8F7EF] hover:bg-[#E95B9C] hover:text-[#080808] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#080808]/65 dark:text-[#F8F7EF]/65">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Or pick a Slangur editorial frame:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {CURATED_FRAMES.map((frame) => {
                    const selected = trimmedImage === frame.url;
                    return (
                      <button
                        key={frame.url}
                        type="button"
                        onClick={() => {
                          setImageUrl(frame.url);
                          setImageError('');
                        }}
                        aria-pressed={selected}
                        className={`group overflow-hidden border-2 text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-[#080808] dark:border-[#F1F56A] ring-2 ring-[#E95B9C]'
                            : 'border-[#080808]/25 dark:border-[#F8F7EF]/20 hover:border-[#080808] dark:hover:border-[#F1F56A]'
                        }`}
                      >
                        <img
                          src={frame.url}
                          alt={frame.label}
                          className="h-16 w-full object-cover"
                        />
                        <span className="block px-2 py-1 text-[11px] font-semibold truncate bg-[#F8F7EF] dark:bg-[#252525] text-[#080808] dark:text-[#F8F7EF]">
                          {frame.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 flex flex-wrap items-center justify-between gap-4 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
              <p className="text-xs text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Publishes live to Slangur. Community raises decide what trends.
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting || uploadingImage}
              >
                {submitting
                  ? 'PUBLISHING...'
                  : currentUser
                    ? 'PUBLISH SLANG →'
                    : 'SIGN IN & PUBLISH →'}
              </Button>
            </div>
          </form>

          {/* Editorial Tips Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 space-y-4">
              <h2 className="font-display text-xl text-[#080808] dark:text-[#F1F56A]">
                HOW TO WRITE A GREAT ENTRY
              </h2>
              <ul className="space-y-3 text-sm leading-relaxed text-[#080808]/80 dark:text-[#F8F7EF]/80">
                <li>
                  <strong className="text-[#080808] dark:text-[#F8F7EF]">01. Capture the vibe.</strong>{' '}
                  Explain not just the literal meaning, but the tone people use when saying it.
                </li>
                <li>
                  <strong className="text-[#080808] dark:text-[#F8F7EF]">02. Drop a real example.</strong>{' '}
                  The best examples sound like an actual text sent at midnight.
                </li>
                <li>
                  <strong className="text-[#080808] dark:text-[#F8F7EF]">03. Keep it original.</strong>{' '}
                  We check for duplicate terms automatically so each word stays focused.
                </li>
              </ul>
            </div>

            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#A6DDAA]/45 dark:bg-[#252525] p-6">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#080808] dark:text-[#A6DDAA]">
                Live Community Publishing
              </p>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/80">
                Words and photos you publish sync live across Slangur under your @username so
                anyone can discover, comment, raise, and share them.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
