import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Redo2,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Square,
  Undo2,
} from 'lucide-react';
import { Button } from '../components/Button';
import { CardCanvasPreview } from '../components/card-studio/CardCanvasPreview';
import { CustomizationPanel } from '../components/card-studio/CustomizationPanel';
import { TemplateSelector } from '../components/card-studio/TemplateSelector';
import { useSlang } from '../context/SlangContext';
import { pickRandomCuriosityLine } from '../lib/cardCuriosityLines';
import {
  CARD_FORMATS,
  CARD_TEMPLATE_MAP,
  getTemplateDefaults,
  switchTemplatePreservingCompatible,
} from '../lib/cardTemplatesConfig';
import {
  exportCardToPngBlob,
  shareOrDownloadCardPng,
  triggerPngBlobDownload,
} from '../lib/cardTemplates';
import {
  CardContentData,
  CardCustomization,
  CardExportFormat,
  CardTemplateId,
  CardValidationResult,
} from '../types/cardStudio';

interface StudioSnapshot {
  templateId: CardTemplateId;
  formatId: CardExportFormat;
  customization: CardCustomization;
  originOverride: string;
  curiosityLine: string;
}

const MAX_HISTORY = 35;

function getSessionKey(slug: string): string {
  return `slangur_card_studio_v1_${slug || 'default'}`;
}

function loadSavedSnapshot(slug: string): StudioSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(getSessionKey(slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudioSnapshot>;
    if (!parsed.templateId || !CARD_TEMPLATE_MAP[parsed.templateId]) return null;
    const formatId: CardExportFormat = parsed.formatId === 'story' ? 'story' : 'portrait';
    const defaults = getTemplateDefaults(parsed.templateId);
    return {
      templateId: parsed.templateId,
      formatId,
      customization: { ...defaults, ...(parsed.customization ?? {}) },
      originOverride: typeof parsed.originOverride === 'string' ? parsed.originOverride : '',
      curiosityLine:
        typeof parsed.curiosityLine === 'string' && parsed.curiosityLine.trim().length > 0
          ? parsed.curiosityLine
          : pickRandomCuriosityLine(),
    };
  } catch {
    return null;
  }
}

export function CardStudioPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const {
    entries,
    currentUser,
    getSlangBySlug,
    resolveSlangBySlug,
    ensureSlangArchiveLoaded,
  } = useSlang();

  const cachedSlugEntry = slug ? getSlangBySlug(slug) : undefined;
  const [resolvingSlug, setResolvingSlug] = useState(Boolean(slug && !cachedSlugEntry));

  useEffect(() => {
    let cancelled = false;
    if (!slug) {
      setResolvingSlug(false);
      void ensureSlangArchiveLoaded();
      return;
    }
    if (cachedSlugEntry) {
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
  }, [slug, cachedSlugEntry, resolveSlangBySlug, ensureSlangArchiveLoaded]);

  // Resolve the active slang entry: route slug -> user's newest slang -> top trending entry
  const activeEntry = useMemo(() => {
    if (slug) {
      if (cachedSlugEntry) return cachedSlugEntry;
      if (resolvingSlug) return null;
    }
    if (currentUser) {
      const own = entries.find(
        (e) => e.creatorUsername.toLowerCase() === currentUser.username.toLowerCase()
      );
      if (own) return own;
    }
    return entries[0] ?? null;
  }, [slug, cachedSlugEntry, resolvingSlug, currentUser, entries]);

  const activeSlug = activeEntry?.slug ?? slug ?? 'default';

  const [templateId, setTemplateId] = useState<CardTemplateId>('editorial');
  const [formatId, setFormatId] = useState<CardExportFormat>('portrait');
  const [customization, setCustomization] = useState<CardCustomization>(() =>
    getTemplateDefaults('editorial')
  );
  const [originOverride, setOriginOverride] = useState<string>('');
  const [curiosityLine, setCuriosityLine] = useState<string>(() => pickRandomCuriosityLine());
  const [customKeys, setCustomKeys] = useState<Set<keyof CardCustomization>>(() => new Set());

  const [past, setPast] = useState<StudioSnapshot[]>([]);
  const [future, setFuture] = useState<StudioSnapshot[]>([]);
  const [validation, setValidation] = useState<CardValidationResult>({
    valid: true,
    errors: [],
    warnings: [],
  });
  const [exporting, setExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [slangSearch, setSlangSearch] = useState('');

  const initializedSlugRef = useRef<string | null>(null);

  // Sync studio state when active slang changes (restoring sessionStorage snapshot if present)
  useEffect(() => {
    if (!activeEntry) return;
    if (initializedSlugRef.current === activeEntry.slug) return;
    initializedSlugRef.current = activeEntry.slug;

    const saved = loadSavedSnapshot(activeEntry.slug);
    if (saved) {
      setTemplateId(saved.templateId);
      setFormatId(saved.formatId);
      setCustomization(saved.customization);
      setOriginOverride(saved.originOverride);
      setCuriosityLine(saved.curiosityLine);
    } else {
      setOriginOverride(activeEntry.example ?? '');
      setCuriosityLine((prev) => pickRandomCuriosityLine(prev));
    }
    setPast([]);
    setFuture([]);
    setExportError(null);
    setExportFeedback(null);
  }, [activeEntry]);

  // Persist current editor state to sessionStorage so refresh recovers cleanly
  useEffect(() => {
    if (!activeEntry) return;
    try {
      const payload: StudioSnapshot = {
        templateId,
        formatId,
        customization,
        originOverride,
        curiosityLine,
      };
      window.sessionStorage.setItem(getSessionKey(activeSlug), JSON.stringify(payload));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [activeEntry, activeSlug, templateId, formatId, customization, originOverride, curiosityLine]);

  const pushHistory = useCallback(() => {
    setPast((prev) => [
      ...prev.slice(-(MAX_HISTORY - 1)),
      { templateId, formatId, customization, originOverride, curiosityLine },
    ]);
    setFuture([]);
  }, [templateId, formatId, customization, originOverride, curiosityLine]);

  const handleSelectTemplate = useCallback(
    (nextId: CardTemplateId) => {
      if (nextId === templateId) return;
      pushHistory();
      setCustomization((prev) =>
        switchTemplatePreservingCompatible(prev, templateId, nextId, customKeys)
      );
      setTemplateId(nextId);
    },
    [templateId, customKeys, pushHistory]
  );

  const handleSelectFormat = useCallback(
    (nextFormat: CardExportFormat) => {
      if (nextFormat === formatId) return;
      pushHistory();
      setFormatId(nextFormat);
    },
    [formatId, pushHistory]
  );

  const handleCustomizationChange = useCallback(
    <K extends keyof CardCustomization>(key: K, value: CardCustomization[K]) => {
      pushHistory();
      setCustomization((prev) => ({ ...prev, [key]: value }));
      setCustomKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    },
    [pushHistory]
  );

  const handleOriginChange = useCallback(
    (val: string) => {
      pushHistory();
      setOriginOverride(val);
    },
    [pushHistory]
  );

  const handleRefreshCuriosityLine = useCallback(() => {
    pushHistory();
    setCuriosityLine((prev) => pickRandomCuriosityLine(prev));
  }, [pushHistory]);

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setFuture((f) => [
      { templateId, formatId, customization, originOverride, curiosityLine },
      ...f,
    ]);
    setPast((p) => p.slice(0, -1));
    setTemplateId(previous.templateId);
    setFormatId(previous.formatId);
    setCustomization(previous.customization);
    setOriginOverride(previous.originOverride);
    setCuriosityLine(previous.curiosityLine);
  }, [past, templateId, formatId, customization, originOverride, curiosityLine]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((p) => [
      ...p,
      { templateId, formatId, customization, originOverride, curiosityLine },
    ]);
    setFuture((f) => f.slice(1));
    setTemplateId(next.templateId);
    setFormatId(next.formatId);
    setCustomization(next.customization);
    setOriginOverride(next.originOverride);
    setCuriosityLine(next.curiosityLine);
  }, [future, templateId, formatId, customization, originOverride, curiosityLine]);

  const handleResetDefaults = useCallback(() => {
    pushHistory();
    setCustomization(getTemplateDefaults(templateId));
    setCustomKeys(new Set());
    if (activeEntry) {
      setOriginOverride(activeEntry.example ?? '');
    }
    setCuriosityLine((prev) => pickRandomCuriosityLine(prev));
    setExportFeedback('Reset to template defaults');
    window.setTimeout(() => setExportFeedback(null), 2200);
  }, [templateId, activeEntry, pushHistory]);

  const cardContent = useMemo<CardContentData>(() => {
    if (!activeEntry) {
      return {
        term: '',
        definition: '',
        origin: '',
        curiosityLine: '',
        category: 'Internet Culture',
        creatorUsername: 'slangur',
        websiteUrl: 'slangur.app',
      };
    }
    return {
      term: activeEntry.term,
      definition: activeEntry.definition,
      origin: originOverride,
      curiosityLine,
      category: activeEntry.category,
      creatorUsername: activeEntry.creatorUsername,
      websiteUrl: 'slangur.app',
    };
  }, [activeEntry, originOverride, curiosityLine]);

  const filteredEntries = useMemo(() => {
    const q = slangSearch.trim().toLowerCase();
    const sorted = [...entries].sort((a, b) => {
      if (currentUser) {
        const aOwn = a.creatorUsername.toLowerCase() === currentUser.username.toLowerCase() ? 1 : 0;
        const bOwn = b.creatorUsername.toLowerCase() === currentUser.username.toLowerCase() ? 1 : 0;
        if (aOwn !== bOwn) return bOwn - aOwn;
      }
      return b.score - a.score;
    });
    if (!q) return sorted.slice(0, 40);
    return sorted
      .filter(
        (e) =>
          e.term.toLowerCase().includes(q) ||
          e.creatorUsername.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [entries, slangSearch, currentUser]);

  const handleDownloadPng = async () => {
    if (exporting || !activeEntry) return;
    setExporting(true);
    setExportError(null);
    try {
      const result = await exportCardToPngBlob(cardContent, templateId, formatId, customization);
      if (!result.ok) {
        setExportError(result.error);
        return;
      }
      triggerPngBlobDownload(result.blob, result.filename);
      setExportFeedback(`Saved ${result.width}×${result.height} PNG`);
      window.setTimeout(() => setExportFeedback(null), 3200);
    } catch {
      setExportError('Unable to export PNG right now. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleSharePng = async () => {
    if (exporting || !activeEntry) return;
    setExporting(true);
    setExportError(null);
    try {
      const result = await exportCardToPngBlob(cardContent, templateId, formatId, customization);
      if (!result.ok) {
        setExportError(result.error);
        return;
      }
      const outcome = await shareOrDownloadCardPng(result.blob, result.filename, cardContent);
      if (outcome === 'shared') {
        setExportFeedback('Card shared!');
      } else if (outcome === 'downloaded') {
        setExportFeedback(`PNG downloaded (${result.width}×${result.height})`);
      }
      if (outcome !== 'cancelled') {
        window.setTimeout(() => setExportFeedback(null), 3200);
      }
    } catch {
      setExportError('Unable to share card right now. Try Download PNG instead.');
    } finally {
      setExporting(false);
    }
  };

  if (!activeEntry && resolvingSlug) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
        <p className="font-display text-2xl text-[#080808] dark:text-[#F1F56A]">
          LOADING CARD STUDIO...
        </p>
      </div>
    );
  }

  if (!activeEntry) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg text-center border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-8 editorial-shadow">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[#E95B9C]">
            Slangur Card Studio
          </p>
          <h1 className="mt-2 font-display text-3xl text-[#080808] dark:text-[#F8F7EF]">
            PICK A SLANG TO DESIGN.
          </h1>
          <p className="mt-3 text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75">
            No slang words are loaded yet. Publish your first slang or explore the archive to create
            shareable cards.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="primary" onClick={() => navigate('/explore')}>
              Explore Slang
            </Button>
            <Button variant="secondary" onClick={() => navigate('/submit')}>
              Create Slang
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const activeTemplateMeta = CARD_TEMPLATE_MAP[templateId];
  const activeFormatMeta = CARD_FORMATS[formatId];

  return (
    <div className="min-h-screen bg-[#F8F7EF] dark:bg-[#101010] pb-10">
      {/* Studio Top Bar */}
      <header className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#1C1C1C]">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              to={`/slang/${activeEntry.slug}`}
              aria-label="Back to slang detail"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#080808]/75 hover:text-[#080808] dark:text-[#F8F7EF]/75 dark:hover:text-[#F1F56A] transition-colors shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back to slang</span>
            </Link>
            <span className="hidden sm:inline text-[#080808]/25 dark:text-[#F8F7EF]/25" aria-hidden="true">
              /
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-xl leading-none tracking-tight text-[#080808] dark:text-[#F8F7EF] truncate">
                CARD STUDIO
              </h1>
              <p className="mt-0.5 font-mono text-[10px] sm:text-[11px] text-[#080808]/60 dark:text-[#F8F7EF]/60 truncate">
                {activeEntry.term} · {activeTemplateMeta.name}
              </p>
            </div>
          </div>

          {/* Undo / Redo / Reset Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              aria-label="Undo last change"
              data-testid="studio-undo-btn"
              title="Undo"
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center border-2 border-[#080808]/30 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              aria-label="Redo change"
              data-testid="studio-redo-btn"
              title="Redo"
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center border-2 border-[#080808]/30 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              data-testid="studio-reset-btn"
              title="Reset to template defaults"
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 px-2 sm:px-3 text-xs font-bold border-2 border-[#080808]/30 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset defaults</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace: Desktop 3-Pane / Mobile Preview-First Stack */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT PANE (Desktop only): Slang Selector + 8-Template Gallery */}
          <aside className="hidden xl:block xl:col-span-3 space-y-5 sticky top-6">
            {/* Switch Slang Picker */}
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="studio-slang-select-desktop"
                  className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#080808]/65 dark:text-[#F1F56A]"
                >
                  Slang Entry
                </label>
                <span className="font-mono text-[10px] text-[#080808]/55 dark:text-[#F8F7EF]/55">
                  @{activeEntry.creatorUsername}
                </span>
              </div>
              <input
                type="search"
                value={slangSearch}
                onFocus={() => void ensureSlangArchiveLoaded()}
                onChange={(e) => {
                  setSlangSearch(e.target.value);
                  void ensureSlangArchiveLoaded();
                }}
                placeholder="Filter slangs..."
                className="w-full border border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#F8F7EF] dark:bg-[#101010] px-2.5 py-1.5 text-xs text-[#080808] dark:text-[#F8F7EF] focus:outline-none focus:border-[#080808] dark:focus:border-[#F1F56A]"
              />
              <select
                id="studio-slang-select-desktop"
                value={activeEntry.slug}
                onFocus={() => void ensureSlangArchiveLoaded()}
                onChange={(e) => navigate(`/studio/${e.target.value}`)}
                className="w-full border-2 border-[#080808]/35 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010] px-2.5 py-2 text-xs font-bold text-[#080808] dark:text-[#F8F7EF]"
              >
                {filteredEntries.map((item) => (
                  <option key={item.id} value={item.slug}>
                    {item.term} — @{item.creatorUsername}
                  </option>
                ))}
              </select>
            </div>

            {/* 8 Unique Templates Gallery */}
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between px-0.5">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#080808]/70 dark:text-[#F1F56A]">
                  8 Templates
                </h2>
                <span className="font-mono text-[10px] text-[#080808]/55 dark:text-[#F8F7EF]/55">
                  {activeTemplateMeta.styleGroup}
                </span>
              </div>
              <TemplateSelector
                selectedId={templateId}
                onSelect={handleSelectTemplate}
                orientation="vertical"
              />
            </div>
          </aside>

          {/* CENTER STAGE: Format Switcher + Large Live Canvas Preview + Download / Share */}
          <section className="xl:col-span-5 min-w-0 flex flex-col items-center space-y-5">
            {/* Mobile Slang Picker */}
            <div className="w-full xl:hidden flex items-center gap-2">
              <label htmlFor="studio-slang-select-mobile" className="sr-only">
                Choose slang entry
              </label>
              <select
                id="studio-slang-select-mobile"
                value={activeEntry.slug}
                onFocus={() => void ensureSlangArchiveLoaded()}
                onChange={(e) => navigate(`/studio/${e.target.value}`)}
                className="flex-1 border-2 border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C] px-3 py-2 text-xs font-bold text-[#080808] dark:text-[#F8F7EF]"
              >
                {filteredEntries.map((item) => (
                  <option key={item.id} value={item.slug}>
                    {item.term} (@{item.creatorUsername})
                  </option>
                ))}
              </select>
            </div>

            {/* Format Switcher: Social Portrait 4:5 vs Instagram Story 9:16 */}
            <div
              role="radiogroup"
              aria-label="Export format"
              className="w-full max-w-[470px] grid grid-cols-2 border-2 border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={formatId === 'portrait'}
                data-testid="format-portrait-btn"
                onClick={() => handleSelectFormat('portrait')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold border-r-2 border-[#080808] dark:border-[#F8F7EF]/30 transition-colors cursor-pointer ${
                  formatId === 'portrait'
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808]/6 dark:hover:bg-[#F8F7EF]/10'
                }`}
              >
                <Square className="h-3.5 w-3.5 shrink-0" />
                <span>Portrait 4:5</span>
                <span className="hidden sm:inline font-mono text-[10px] opacity-75">
                  1080×1350
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={formatId === 'story'}
                data-testid="format-story-btn"
                onClick={() => handleSelectFormat('story')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold transition-colors cursor-pointer ${
                  formatId === 'story'
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808]/6 dark:hover:bg-[#F8F7EF]/10'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span>Story 9:16</span>
                <span className="hidden sm:inline font-mono text-[10px] opacity-75">
                  1080×1920
                </span>
              </button>
            </div>

            {/* Live High-Resolution Unified Canvas Preview */}
            <CardCanvasPreview
              content={cardContent}
              templateId={templateId}
              formatId={formatId}
              customization={customization}
              onValidationChange={setValidation}
            />

            {/* Validation Alert (only shown when errors or contrast warnings occur) */}
            {(!validation.valid || validation.warnings.length > 0 || exportError) && (
              <div className="w-full max-w-[470px] space-y-2">
                {(exportError || !validation.valid) && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 border-2 border-[#E95B9C] bg-[#E95B9C]/12 px-3.5 py-2.5 text-xs font-semibold text-[#C2185B] dark:text-[#E95B9C]"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      {exportError ?? validation.errors.map((e) => e.message).join(' ')}
                    </span>
                  </div>
                )}
                {validation.valid &&
                  validation.warnings
                    .filter((w) => w.code !== 'FONTS_LOADING')
                    .map((warn) => (
                      <div
                        key={warn.code}
                        className="flex items-start gap-2 border border-[#080808]/30 dark:border-[#F1F56A]/40 bg-[#F1F56A]/20 px-3 py-2 text-xs text-[#080808] dark:text-[#F8F7EF]"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{warn.message}</span>
                      </div>
                    ))}
              </div>
            )}

            {/* Primary Download PNG & Share Actions */}
            <div className="w-full max-w-[470px] flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={exporting || !validation.valid}
                onClick={() => void handleDownloadPng()}
                data-testid="studio-download-png-btn"
                className="flex-1 min-w-0 !px-3 sm:!px-3.5 !text-xs sm:!text-[13px]"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {exporting
                    ? 'RENDERING PNG...'
                    : `DOWNLOAD PNG (${activeFormatMeta.width}×${activeFormatMeta.height})`}
                </span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={exporting || !validation.valid}
                onClick={() => void handleSharePng()}
                data-testid="studio-share-png-btn"
                className="!px-3.5 sm:!px-4 !text-xs sm:!text-[13px] shrink-0"
              >
                <Share2 className="h-4 w-4 shrink-0" />
                <span>Share</span>
              </Button>
            </div>

            {exportFeedback && (
              <p
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 border-2 border-[#080808] bg-[#A6DDAA] px-3 py-1.5 font-mono text-xs font-bold text-[#080808]"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                {exportFeedback}
              </p>
            )}

            {/* Mobile Horizontal Template Strip */}
            <div className="w-full xl:hidden pt-1 space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#080808]/70 dark:text-[#F1F56A]">
                  Templates ({activeTemplateMeta.number}/08)
                </h2>
                <span className="font-mono text-[11px] text-[#080808]/60 dark:text-[#F8F7EF]/60">
                  {activeTemplateMeta.name}
                </span>
              </div>
              <TemplateSelector
                selectedId={templateId}
                onSelect={handleSelectTemplate}
                orientation="horizontal"
              />
            </div>
          </section>

          {/* RIGHT PANE: Customisation Controls (Always visible on desktop, collapsible on mobile) */}
          <aside className="xl:col-span-4 space-y-3 xl:sticky xl:top-6">
            {/* Mobile Collapsible Toggle */}
            <button
              type="button"
              onClick={() => setMobileControlsOpen((o) => !o)}
              aria-expanded={mobileControlsOpen}
              data-testid="mobile-customize-toggle"
              className="xl:hidden w-full flex items-center justify-between border-2 border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C] px-4 py-3 text-sm font-bold text-[#080808] dark:text-[#F8F7EF] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4" />
                Customize Typography, Colors & Layout
              </span>
              {mobileControlsOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            <div className={`${mobileControlsOpen ? 'block' : 'hidden'} xl:block`}>
              <div className="hidden xl:flex items-baseline justify-between mb-2.5 px-0.5">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#080808]/70 dark:text-[#F1F56A]">
                  Customize Card
                </h2>
                <span className="font-mono text-[10px] text-[#080808]/55 dark:text-[#F8F7EF]/55">
                  100% client-side PNG
                </span>
              </div>

              <CustomizationPanel
                customization={customization}
                originText={originOverride}
                onOriginTextChange={handleOriginChange}
                curiosityLine={curiosityLine}
                onRefreshCuriosityLine={handleRefreshCuriosityLine}
                onChange={handleCustomizationChange}
              />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
