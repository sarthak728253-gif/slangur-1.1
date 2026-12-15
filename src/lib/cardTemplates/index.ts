import {
  CardContentData,
  CardCustomization,
  CardExportFormat,
  CardTemplateId,
  CardValidationResult,
  ComputedCardLayout,
} from '../../types/cardStudio';
import { ensureCardFontsLoaded } from '../cardFonts';
import {
  computeCardLayout,
  createCanvasMeasureFn,
  validateCardLayout,
} from '../cardStudioLayout';
import { CARD_FORMATS } from '../cardTemplatesConfig';
import { renderBrutalistTemplate } from './brutalistTemplate';
import { fillBackground, TemplateRenderer } from './drawPrimitives';
import { renderEditorialTemplate } from './editorialTemplate';
import { renderGlitchTemplate } from './glitchTemplate';
import { renderLuxeTemplate } from './luxeTemplate';
import { renderNeonTemplate } from './neonTemplate';
import { renderPopTemplate } from './popTemplate';
import { renderStickerTemplate } from './stickerTemplate';
import { renderY2kTemplate } from './y2kTemplate';

export const TEMPLATE_RENDERERS: Record<CardTemplateId, TemplateRenderer> = {
  editorial: renderEditorialTemplate,
  neon: renderNeonTemplate,
  y2k: renderY2kTemplate,
  brutalist: renderBrutalistTemplate,
  sticker: renderStickerTemplate,
  luxe: renderLuxeTemplate,
  glitch: renderGlitchTemplate,
  pop: renderPopTemplate,
};

export interface CardRenderResult {
  layout: ComputedCardLayout;
  validation: CardValidationResult;
}

/**
 * Single unified Canvas 2D renderer used for BOTH live preview and full-resolution
 * PNG export. Guarantees pixel-exact parity between preview and downloaded image.
 */
export function renderCardToCanvas(
  canvas: HTMLCanvasElement,
  content: CardContentData,
  templateId: CardTemplateId,
  formatId: CardExportFormat,
  customization: CardCustomization,
  fontsReady = true
): CardRenderResult {
  const format = CARD_FORMATS[formatId];
  if (canvas.width !== format.width) canvas.width = format.width;
  if (canvas.height !== format.height) canvas.height = format.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallbackLayout = computeCardLayout(content, templateId, formatId, customization);
    return {
      layout: fallbackLayout,
      validation: validateCardLayout(fallbackLayout, content, customization, fontsReady),
    };
  }

  const measure = createCanvasMeasureFn(ctx);
  const layout = computeCardLayout(content, templateId, formatId, customization, measure);
  const validation = validateCardLayout(layout, content, customization, fontsReady);

  ctx.save();
  ctx.clearRect(0, 0, format.width, format.height);

  // Base background (solid or preset gradient)
  fillBackground(ctx, format.width, format.height, customization);

  // Dispatch to the chosen independent template renderer
  const renderer = TEMPLATE_RENDERERS[templateId] ?? renderEditorialTemplate;
  renderer({ ctx, content, customization, layout });

  ctx.restore();

  return { layout, validation };
}

export function buildCardFilename(
  term: string,
  templateId: CardTemplateId,
  formatId: CardExportFormat
): string {
  const cleanTerm = term
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'slang';
  return `slangur-${cleanTerm}-${templateId}-${formatId}.png`;
}

/**
 * Renders an exact 1080×1350 or 1080×1920 PNG Blob entirely client-side
 * after verifying web fonts are ready and pre-export layout validation passes.
 * Zero Firebase Storage or Firestore calls.
 */
export async function exportCardToPngBlob(
  content: CardContentData,
  templateId: CardTemplateId,
  formatId: CardExportFormat,
  customization: CardCustomization
): Promise<{
  ok: true;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  validation: CardValidationResult;
} | {
  ok: false;
  error: string;
  validation?: CardValidationResult;
}> {
  const fontsReady = await ensureCardFontsLoaded([
    customization.titleFontId,
    customization.bodyFontId,
    'archivo-black',
    'ibm-mono',
  ]);

  const offscreen = document.createElement('canvas');
  const format = CARD_FORMATS[formatId];
  offscreen.width = format.width;
  offscreen.height = format.height;

  const { validation } = renderCardToCanvas(
    offscreen,
    content,
    templateId,
    formatId,
    customization,
    fontsReady
  );

  if (!validation.valid) {
    return {
      ok: false,
      error: validation.errors[0]?.message ?? 'Layout validation failed before export.',
      validation,
    };
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    offscreen.toBlob((result) => resolve(result), 'image/png', 1.0);
  });

  if (!blob || blob.size === 0) {
    return {
      ok: false,
      error: 'Could not encode PNG image in this browser.',
      validation,
    };
  }

  return {
    ok: true,
    blob,
    filename: buildCardFilename(content.term, templateId, formatId),
    width: format.width,
    height: format.height,
    validation,
  };
}

/**
 * Triggers a direct client-side file download via Blob Object URL and
 * revokes the URL promptly to prevent memory leaks.
 */
export function triggerPngBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 4000);
}

/**
 * Shares the generated PNG directly via the Web Share API when supported on the
 * device, falling back cleanly to direct PNG download otherwise.
 */
export async function shareOrDownloadCardPng(
  blob: Blob,
  filename: string,
  content: CardContentData
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        await navigator.share({
          title: `${content.term} — slangur.`,
          text: `"${content.term}" on Slangur`,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to direct download on any non-abort share error
    }
  }

  triggerPngBlobDownload(blob, filename);
  return 'downloaded';
}
