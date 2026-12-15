import {
  CardContentData,
  CardCustomization,
  CardExportFormat,
  CardTemplateId,
  CardValidationIssue,
  CardValidationResult,
  ComputedCardLayout,
  LayoutBox,
  WrappedTextBlock,
} from '../types/cardStudio';
import { getCardFontSpec } from './cardFonts';
import { CARD_FORMATS } from './cardTemplatesConfig';

export type TextMeasureFn = (
  text: string,
  fontPx: number,
  fontFamily: string,
  fontWeight: string,
  letterSpacing: number
) => number;

/**
 * Deterministic text width estimator used in non-DOM environments (Node tests)
 * or before canvas context is bound. Deliberately slightly conservative so text
 * never overflows when rendered with real font metrics.
 */
export const fallbackMeasureText: TextMeasureFn = (
  text,
  fontPx,
  fontFamily,
  fontWeight,
  letterSpacing
) => {
  if (!text) return 0;
  const isMono = fontFamily.toLowerCase().includes('mono');
  const isCondensed = fontFamily.toLowerCase().includes('bangers');
  const isHeavy = Number(fontWeight) >= 800 || fontFamily.toLowerCase().includes('archivo');

  let baseRatio = 0.56;
  if (isMono) baseRatio = 0.62;
  else if (isCondensed) baseRatio = 0.44;
  else if (isHeavy) baseRatio = 0.63;

  // Count grapheme-friendly code points (handles emojis cleanly)
  const chars = Array.from(text);
  let width = 0;
  for (const ch of chars) {
    if (ch === ' ') {
      width += fontPx * 0.3;
    } else if ('ilI1|.,!:\'"`'.includes(ch)) {
      width += fontPx * (isMono ? 0.62 : 0.3);
    } else if ('mwMW@#%&'.includes(ch)) {
      width += fontPx * (isMono ? 0.62 : 0.82);
    } else if (ch.codePointAt(0)! > 0x2000) {
      // Emoji / wide Unicode glyph
      width += fontPx * 1.05;
    } else {
      width += fontPx * baseRatio;
    }
  }
  if (chars.length > 1) {
    width += (chars.length - 1) * letterSpacing;
  }
  return Math.max(0, width);
};

/**
 * Creates a browser Canvas 2D exact measurement function.
 */
export function createCanvasMeasureFn(ctx: CanvasRenderingContext2D): TextMeasureFn {
  return (text, fontPx, fontFamily, fontWeight, letterSpacing) => {
    if (!text) return 0;
    ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
    const baseWidth = ctx.measureText(text).width;
    const count = Array.from(text).length;
    const tracking = count > 1 ? (count - 1) * letterSpacing : 0;
    return Math.max(0, baseWidth + tracking);
  };
}

/**
 * Intelligent word-wrapping that preserves every single character of input text
 * (never silently truncates or drops words), handles explicit line breaks,
 * emojis, and splits extra-long single tokens cleanly so no word ever overflows.
 */
export function wrapMeasuredText(
  rawText: string,
  maxWidth: number,
  fontPx: number,
  fontFamily: string,
  fontWeight: string,
  letterSpacing: number,
  measure: TextMeasureFn
): { lines: string[]; maxLineWidth: number } {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { lines: [], maxLineWidth: 0 };
  }

  const safeMaxWidth = Math.max(120, maxWidth);
  const paragraphs = normalized.split('\n');
  const lines: string[] = [];
  let maxLineWidth = 0;

  const pushLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    lines.push(trimmed);
    const w = measure(trimmed, fontPx, fontFamily, fontWeight, letterSpacing);
    if (w > maxLineWidth) maxLineWidth = w;
  };

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      const candidateW = measure(candidate, fontPx, fontFamily, fontWeight, letterSpacing);

      if (candidateW <= safeMaxWidth) {
        current = candidate;
        continue;
      }

      // If current line already has words, flush it first
      if (current) {
        pushLine(current);
        current = '';
      }

      // Check if the single word fits on its own line
      const wordW = measure(word, fontPx, fontFamily, fontWeight, letterSpacing);
      if (wordW <= safeMaxWidth) {
        current = word;
        continue;
      }

      // Single token wider than maxWidth: safely wrap by code points (never clips)
      const chars = Array.from(word);
      let chunk = '';
      for (const ch of chars) {
        const nextChunk = chunk + ch;
        if (measure(nextChunk, fontPx, fontFamily, fontWeight, letterSpacing) <= safeMaxWidth) {
          chunk = nextChunk;
        } else {
          if (chunk) pushLine(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }

    if (current) {
      pushLine(current);
    }
  }

  return { lines, maxLineWidth };
}

function getTemplatePaddingInset(templateId: CardTemplateId): number {
  switch (templateId) {
    case 'brutalist':
      return 36;
    case 'pop':
      return 40;
    case 'luxe':
      return 48;
    case 'sticker':
      return 34;
    case 'y2k':
      return 36;
    case 'neon':
      return 34;
    case 'glitch':
      return 32;
    case 'editorial':
    default:
      return 28;
  }
}

function getTemplatePanelPadding(templateId: CardTemplateId): {
  meaningPadX: number;
  meaningPadY: number;
  originPadX: number;
  originPadY: number;
} {
  switch (templateId) {
    case 'pop':
      // Comic speech bubble needs comfortable inner padding
      return { meaningPadX: 44, meaningPadY: 34, originPadX: 32, originPadY: 22 };
    case 'sticker':
      return { meaningPadX: 38, meaningPadY: 30, originPadX: 30, originPadY: 22 };
    case 'brutalist':
      return { meaningPadX: 36, meaningPadY: 30, originPadX: 28, originPadY: 22 };
    case 'neon':
    case 'glitch':
      return { meaningPadX: 34, meaningPadY: 28, originPadX: 28, originPadY: 22 };
    case 'y2k':
      return { meaningPadX: 38, meaningPadY: 30, originPadX: 30, originPadY: 22 };
    case 'luxe':
    case 'editorial':
    default:
      return { meaningPadX: 12, meaningPadY: 14, originPadX: 26, originPadY: 18 };
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Pure deterministic layout engine shared by BOTH the live studio preview and
 * the high-resolution PNG exporter. Guarantees:
 * - Distinct safe areas for 1080×1350 Portrait and 1080×1920 Instagram Story
 * - Automatic omission of origin block when empty/hidden (zero empty gap)
 * - Dynamic font auto-scaling within safe min/max bounds so long terms & long
 *   definitions never overflow or overlap other elements
 * - Respects user layout, spacing, and branding position choices without collisions
 */
export function computeCardLayout(
  content: CardContentData,
  templateId: CardTemplateId,
  formatId: CardExportFormat,
  customization: CardCustomization,
  measure: TextMeasureFn = fallbackMeasureText
): ComputedCardLayout {
  const format = CARD_FORMATS[formatId];
  const inset = getTemplatePaddingInset(templateId);
  const panelPad = getTemplatePanelPadding(templateId);

  const safeArea = {
    x: format.safeMargins.left + inset,
    y: format.safeMargins.top + (formatId === 'story' ? 10 : inset * 0.5),
    width: format.width - (format.safeMargins.left + format.safeMargins.right) - inset * 2,
    height:
      format.height -
      (format.safeMargins.top + format.safeMargins.bottom) -
      (formatId === 'story' ? 20 : inset),
  };

  const titleFont = getCardFontSpec(customization.titleFontId);
  const bodyFont = getCardFontSpec(customization.bodyFontId);
  const monoFont = getCardFontSpec('ibm-mono');

  const trimmedTerm = content.term.trim();
  const trimmedDefinition = content.definition.trim();
  const trimmedOrigin = (content.origin ?? '').trim();
  const hasOrigin = Boolean(customization.showOrigin && trimmedOrigin.length > 0);
  const trimmedCuriosity = (content.curiosityLine ?? '').trim();
  const hasCuriosity = Boolean(customization.showCuriosityLine && trimmedCuriosity.length > 0);

  const logoHeightMap = { sm: 42, md: 54, lg: 68 } as const;
  const brandHeight = customization.showLogo ? logoHeightMap[customization.logoSize] : 0;
  const categoryHeight = customization.showCategoryBadge && content.category.trim() ? 42 : 0;
  const footerHeight = customization.showWebsite ? 68 : 54;

  const spacingMult =
    customization.spacing === 'compact' ? 0.8 : customization.spacing === 'airy' ? 1.22 : 1.0;

  const isStory = formatId === 'story';
  const baseGap = Math.round((isStory ? 40 : 28) * spacingMult);

  // Determine top header slot and bottom footer slot depending on brandingPosition
  const topBrandBox: LayoutBox | null =
    customization.showLogo && customization.brandingPosition === 'top'
      ? {
          id: 'brand',
          x: safeArea.x,
          y: safeArea.y,
          width: safeArea.width,
          height: brandHeight,
        }
      : null;

  const bottomBrandHeight =
    customization.showLogo && customization.brandingPosition === 'bottom' ? brandHeight + 12 : 0;

  const footerTotalHeight = footerHeight + bottomBrandHeight;
  const footerBox: LayoutBox = {
    id: 'footer',
    x: safeArea.x,
    y: safeArea.y + safeArea.height - footerHeight,
    width: safeArea.width,
    height: footerHeight,
  };

  const bottomBrandBox: LayoutBox | null =
    customization.showLogo && customization.brandingPosition === 'bottom'
      ? {
          id: 'brand',
          x: safeArea.x,
          y: footerBox.y - brandHeight - 12,
          width: safeArea.width,
          height: brandHeight,
        }
      : null;

  const brandBox = topBrandBox ?? bottomBrandBox;

  // Optional subtle curiosity microcopy positioned naturally above the footer/bottom branding
  const curiosityAnchorBottomY = bottomBrandBox ? bottomBrandBox.y : footerBox.y;
  let curiosityBlock: WrappedTextBlock | null = null;
  if (hasCuriosity) {
    const curiosityPx = isStory ? 22 : 20;
    const curiosityLineH = Math.round(curiosityPx * 1.32);
    const curiosityWrapped = wrapMeasuredText(
      trimmedCuriosity,
      safeArea.width,
      curiosityPx,
      bodyFont.canvasFamily,
      '500',
      0.2,
      measure
    );
    const curiosityTotalH = Math.max(curiosityLineH, curiosityWrapped.lines.length * curiosityLineH);
    const bottomGap = isStory ? 26 : 18;
    const curiosityBox: LayoutBox = {
      id: 'curiosity',
      x: safeArea.x,
      y: curiosityAnchorBottomY - bottomGap - curiosityTotalH,
      width: safeArea.width,
      height: curiosityTotalH,
    };
    curiosityBlock = {
      lines: curiosityWrapped.lines,
      fontSize: curiosityPx,
      lineHeightPx: curiosityLineH,
      totalHeight: curiosityTotalH,
      maxLineWidth: curiosityWrapped.maxLineWidth,
      box: curiosityBox,
    };
  }

  // Content vertical bounds strictly between header and curiosity/footer
  const contentTopY = topBrandBox ? topBrandBox.y + topBrandBox.height + baseGap : safeArea.y;
  const contentBottomY =
    (curiosityBlock ? curiosityBlock.box.y : curiosityAnchorBottomY) -
    Math.max(22, Math.round(baseGap * 0.85));
  const availableContentHeight = Math.max(220, contentBottomY - contentTopY);

  // Starting desired font sizes based on term/definition length and user scales
  const termLen = Array.from(trimmedTerm).length;
  const defLen = Array.from(trimmedDefinition).length;

  let baseTitlePx = isStory ? 114 : 102;
  if (termLen > 24) baseTitlePx = isStory ? 84 : 76;
  else if (termLen > 16) baseTitlePx = isStory ? 96 : 86;
  else if (termLen <= 6) baseTitlePx = isStory ? 128 : 114;

  let baseMeaningPx = isStory ? 42 : 38;
  if (defLen > 220) baseMeaningPx = isStory ? 34 : 30;
  else if (defLen > 140) baseMeaningPx = isStory ? 37 : 33;

  const baseOriginPx = isStory ? 30 : 27;

  const desiredTitlePx = clamp(
    Math.round(baseTitlePx * customization.titleSizeScale),
    42,
    152
  );
  const desiredMeaningPx = clamp(
    Math.round(baseMeaningPx * customization.bodySizeScale),
    24,
    56
  );
  const desiredOriginPx = clamp(
    Math.round(baseOriginPx * customization.bodySizeScale),
    21,
    38
  );

  const titleMaxWidth = safeArea.width;
  const meaningMaxWidth = Math.max(240, safeArea.width - panelPad.meaningPadX * 2);
  const originMaxWidth = Math.max(240, safeArea.width - panelPad.originPadX * 2);

  // Iterative fit solver: gently scales down typography if combined height exceeds availableContentHeight
  let scale = 1.0;
  let titlePx = desiredTitlePx;
  let meaningPx = desiredMeaningPx;
  let originPx = desiredOriginPx;

  let titleWrapped = { lines: [] as string[], maxLineWidth: 0 };
  let meaningWrapped = { lines: [] as string[], maxLineWidth: 0 };
  let originWrapped = { lines: [] as string[], maxLineWidth: 0 };

  let titleLineH = 0;
  let meaningLineH = 0;
  let originLineH = 0;

  let titleBoxH = 0;
  let meaningBoxH = 0;
  let originBoxH = 0;
  let blockGap = baseGap;

  const titleWeight =
    customization.titleFontId === 'bangers'
      ? '400'
      : customization.fontWeight === '400'
        ? '700'
        : customization.fontWeight;
  const bodyWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;

  const originLabelH = hasOrigin ? 32 : 0;
  const speechTailAllowance = templateId === 'pop' ? 24 : 0;

  for (let attempt = 0; attempt < 22; attempt++) {
    titlePx = Math.max(32, Math.round(desiredTitlePx * scale));
    meaningPx = Math.max(20, Math.round(desiredMeaningPx * scale));
    originPx = Math.max(18, Math.round(desiredOriginPx * scale));
    blockGap = Math.max(18, Math.round(baseGap * Math.max(0.75, scale)));

    const titleLineRatio = templateId === 'bangers' as string || customization.titleFontId === 'bangers'
      ? 1.06
      : 1.04;
    titleLineH = Math.round(titlePx * titleLineRatio);
    meaningLineH = Math.round(meaningPx * customization.lineHeight);
    originLineH = Math.round(originPx * Math.min(1.5, customization.lineHeight));

    titleWrapped = wrapMeasuredText(
      trimmedTerm,
      titleMaxWidth,
      titlePx,
      titleFont.canvasFamily,
      titleWeight,
      customization.letterSpacing,
      measure
    );

    meaningWrapped = wrapMeasuredText(
      trimmedDefinition,
      meaningMaxWidth,
      meaningPx,
      bodyFont.canvasFamily,
      bodyWeight,
      Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.2)),
      measure
    );

    originWrapped = hasOrigin
      ? wrapMeasuredText(
          `“${trimmedOrigin}”`,
          originMaxWidth,
          originPx,
          bodyFont.canvasFamily,
          '500',
          0,
          measure
        )
      : { lines: [], maxLineWidth: 0 };

    titleBoxH = Math.max(titleLineH, titleWrapped.lines.length * titleLineH + 10);
    meaningBoxH =
      Math.max(meaningLineH, meaningWrapped.lines.length * meaningLineH) +
      panelPad.meaningPadY * 2 +
      speechTailAllowance;
    originBoxH = hasOrigin
      ? Math.max(originLineH, originWrapped.lines.length * originLineH) +
        panelPad.originPadY * 2 +
        originLabelH
      : 0;

    const categorySlot = categoryHeight > 0 ? categoryHeight + Math.round(blockGap * 0.6) : 0;
    const originSlot = hasOrigin ? blockGap + originBoxH : 0;
    const totalNeeded = categorySlot + titleBoxH + blockGap + meaningBoxH + originSlot;

    if (totalNeeded <= availableContentHeight) {
      break;
    }

    scale *= 0.91;
  }

  // Compute exact vertical placement using remaining free space cleanly
  const categorySlotH = categoryHeight > 0 ? categoryHeight + Math.round(blockGap * 0.65) : 0;
  const originSlotH = hasOrigin ? blockGap + originBoxH : 0;
  const totalStackHeight = categorySlotH + titleBoxH + blockGap + meaningBoxH + originSlotH;
  const slack = Math.max(0, availableContentHeight - totalStackHeight);

  // Anchor top of stack according to user's titlePosition preference
  let startOffsetRatio = 0.28;
  if (customization.titlePosition === 'top') startOffsetRatio = 0.06;
  else if (customization.titlePosition === 'center') startOffsetRatio = 0.45;
  else if (customization.titlePosition === 'balanced') startOffsetRatio = isStory ? 0.3 : 0.24;

  // Extra spacing between title and meaning when meaningPosition is 'anchored'
  let extraMeaningGap = 0;
  if (customization.meaningPosition === 'tight') {
    extraMeaningGap = 0;
  } else if (customization.meaningPosition === 'anchored') {
    extraMeaningGap = Math.round(slack * 0.28);
  } else {
    extraMeaningGap = Math.round(slack * 0.1);
  }

  const remainingSlackAfterMeaning = Math.max(0, slack - extraMeaningGap);
  const stackStartY =
    contentTopY + Math.round(remainingSlackAfterMeaning * startOffsetRatio);

  let cursorY = stackStartY;

  let categoryBox: LayoutBox | null = null;
  if (categoryHeight > 0) {
    categoryBox = {
      id: 'category',
      x: safeArea.x,
      y: cursorY,
      width: safeArea.width,
      height: categoryHeight,
    };
    cursorY += categorySlotH;
  }

  const titleBox: LayoutBox = {
    id: 'title',
    x: safeArea.x,
    y: cursorY,
    width: safeArea.width,
    height: titleBoxH,
  };
  cursorY += titleBoxH + blockGap + extraMeaningGap;

  const dividerY = Math.round(titleBox.y + titleBox.height + (blockGap + extraMeaningGap) * 0.48);

  const meaningBox: LayoutBox = {
    id: 'meaning',
    x: safeArea.x,
    y: cursorY,
    width: safeArea.width,
    height: meaningBoxH,
  };
  cursorY += meaningBoxH;

  let originBlock: WrappedTextBlock | null = null;
  if (hasOrigin) {
    let originY = cursorY + blockGap;
    if (customization.originPosition === 'above-footer') {
      const maxOriginY = contentBottomY - originBoxH;
      originY = Math.max(originY, maxOriginY);
    }
    // Clamp strictly inside contentBottomY
    originY = Math.min(originY, contentBottomY - originBoxH);
    originY = Math.max(originY, meaningBox.y + meaningBox.height + 12);

    const originBox: LayoutBox = {
      id: 'origin',
      x: safeArea.x,
      y: originY,
      width: safeArea.width,
      height: originBoxH,
    };
    originBlock = {
      lines: originWrapped.lines,
      fontSize: originPx,
      lineHeightPx: originLineH,
      totalHeight: originWrapped.lines.length * originLineH,
      maxLineWidth: originWrapped.maxLineWidth,
      box: originBox,
    };
  }

  const titleBlock: WrappedTextBlock = {
    lines: titleWrapped.lines,
    fontSize: titlePx,
    lineHeightPx: titleLineH,
    totalHeight: titleWrapped.lines.length * titleLineH,
    maxLineWidth: titleWrapped.maxLineWidth,
    box: titleBox,
  };

  const meaningBlock: WrappedTextBlock = {
    lines: meaningWrapped.lines,
    fontSize: meaningPx,
    lineHeightPx: meaningLineH,
    totalHeight: meaningWrapped.lines.length * meaningLineH,
    maxLineWidth: meaningWrapped.maxLineWidth,
    box: meaningBox,
  };

  const allBoxes: LayoutBox[] = [
    ...(brandBox ? [brandBox] : []),
    ...(categoryBox ? [categoryBox] : []),
    titleBox,
    meaningBox,
    ...(originBlock ? [originBlock.box] : []),
    ...(curiosityBlock ? [curiosityBlock.box] : []),
    footerBox,
  ];

  // Keep footerTotalHeight referenced cleanly via footerBox & brandBox
  void footerTotalHeight;

  return {
    format,
    safeArea,
    hasOrigin,
    hasCuriosity,
    brandBox,
    categoryBox,
    title: titleBlock,
    meaning: meaningBlock,
    origin: originBlock,
    curiosity: curiosityBlock,
    footerBox,
    dividerY,
    titleFontFamily: titleFont.canvasFamily,
    bodyFontFamily: bodyFont.canvasFamily,
    monoFontFamily: monoFont.canvasFamily,
    allBoxes,
    scaleFactorApplied: scale,
  };
}

function boxesOverlap(a: LayoutBox, b: LayoutBox): boolean {
  const tolerance = 1; // 1px rounding tolerance
  return !(
    a.x + a.width <= b.x + tolerance ||
    b.x + b.width <= a.x + tolerance ||
    a.y + a.height <= b.y + tolerance ||
    b.y + b.height <= a.y + tolerance
  );
}

function parseHexColor(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace('#', '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const a = parseHexColor(hexA);
  const b = parseHexColor(hexB);
  if (!a || !b) return 7;
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Pre-export layout validator. Verifies:
 * 1. Required content exists (term + definition)
 * 2. Every bounding box fits strictly within format safe margins (zero clipping)
 * 3. Zero overlapping elements across the card
 * 4. Every wrapped line fits within its container width
 * 5. Fonts readiness & contrast check
 */
export function validateCardLayout(
  layout: ComputedCardLayout,
  content: CardContentData,
  customization: CardCustomization,
  fontsReady = true
): CardValidationResult {
  const errors: CardValidationIssue[] = [];
  const warnings: CardValidationIssue[] = [];

  if (!content.term.trim()) {
    errors.push({
      code: 'EMPTY_TERM',
      severity: 'error',
      message: 'Slang term is required before exporting.',
    });
  }

  if (!content.definition.trim()) {
    errors.push({
      code: 'EMPTY_DEFINITION',
      severity: 'error',
      message: 'Slang meaning is required before exporting.',
    });
  }

  const { safeArea } = layout;
  for (const box of layout.allBoxes) {
    if (
      box.x < safeArea.x - 2 ||
      box.y < safeArea.y - 2 ||
      box.x + box.width > safeArea.x + safeArea.width + 2 ||
      box.y + box.height > safeArea.y + safeArea.height + 2
    ) {
      errors.push({
        code: 'OUT_OF_SAFE_AREA',
        severity: 'error',
        message: `Element "${box.id}" exceeds the safe export area.`,
      });
    }
  }

  for (let i = 0; i < layout.allBoxes.length; i++) {
    for (let j = i + 1; j < layout.allBoxes.length; j++) {
      const a = layout.allBoxes[i];
      const b = layout.allBoxes[j];
      if (boxesOverlap(a, b)) {
        errors.push({
          code: 'BOX_OVERLAP',
          severity: 'error',
          message: `Elements "${a.id}" and "${b.id}" overlap vertically.`,
        });
      }
    }
  }

  if (layout.title.maxLineWidth > layout.title.box.width + 6) {
    errors.push({
      code: 'TEXT_CLIPPED',
      severity: 'error',
      message: 'Title text exceeds the horizontal safe width.',
    });
  }

  if (layout.meaning.maxLineWidth > layout.meaning.box.width + 6) {
    errors.push({
      code: 'TEXT_CLIPPED',
      severity: 'error',
      message: 'Meaning text exceeds the horizontal safe width.',
    });
  }

  if (!fontsReady) {
    warnings.push({
      code: 'FONTS_LOADING',
      severity: 'warning',
      message: 'Display fonts are still syncing; fallback metric used temporarily.',
    });
  }

  if (!customization.showLogo && !customization.showWebsite) {
    warnings.push({
      code: 'BRANDING_HIDDEN',
      severity: 'warning',
      message: 'Both Slangur logo and website URL are currently hidden.',
    });
  }

  const contrast = getContrastRatio(customization.bgColor, customization.primaryTextColor);
  if (!customization.useGradient && contrast < 3.0) {
    warnings.push({
      code: 'LOW_CONTRAST',
      severity: 'warning',
      message: 'Primary text and background colors have low contrast.',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
