import {
  CardContentData,
  CardCustomization,
  CardLogoSize,
  CardTextAlign,
  ComputedCardLayout,
  LayoutBox,
} from '../../types/cardStudio';
import { getGradientPreset } from '../cardTemplatesConfig';

export interface TemplateRenderContext {
  ctx: CanvasRenderingContext2D;
  content: CardContentData;
  customization: CardCustomization;
  layout: ComputedCardLayout;
}

export type TemplateRenderer = (rc: TemplateRenderContext) => void;

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function fillBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  customization: CardCustomization
): void {
  if (customization.useGradient && customization.gradientId !== 'none') {
    const preset = getGradientPreset(customization.gradientId);
    const rad = ((preset.angleDeg - 90) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const halfDiag = Math.hypot(width, height) / 2;
    const x0 = cx - Math.cos(rad) * halfDiag;
    const y0 = cy - Math.sin(rad) * halfDiag;
    const x1 = cx + Math.cos(rad) * halfDiag;
    const y1 = cy + Math.sin(rad) * halfDiag;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const stop of preset.stops) {
      grad.addColorStop(stop.offset, stop.color);
    }
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = customization.bgColor;
  }
  ctx.fillRect(0, 0, width, height);
}

/**
 * Deterministic lightweight grain/speckle texture (no flickering across redraws).
 */
export function drawDeterministicGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  count = 1400,
  maxAlpha = 0.08
): void {
  ctx.save();
  ctx.fillStyle = color;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const x = nextRand() * width;
    const y = nextRand() * height;
    const size = 1 + nextRand() * 2.2;
    ctx.globalAlpha = nextRand() * maxAlpha;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

export function drawGridPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  step: number,
  strokeStyle: string,
  lineWidth = 1
): void {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawDotGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  step: number,
  radius: number,
  fillStyle: string
): void {
  ctx.save();
  ctx.fillStyle = fillStyle;
  for (let y = step / 2; y < height; y += step) {
    for (let x = step / 2; x < width; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawHalftoneCorner(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  maxDist: number,
  step: number,
  maxRadius: number,
  fillStyle: string,
  canvasW: number,
  canvasH: number
): void {
  ctx.save();
  ctx.fillStyle = fillStyle;
  const startX = Math.max(0, Math.floor((originX - maxDist) / step) * step);
  const endX = Math.min(canvasW, originX + maxDist);
  const startY = Math.max(0, Math.floor((originY - maxDist) / step) * step);
  const endY = Math.min(canvasH, originY + maxDist);

  for (let y = startY; y <= endY; y += step) {
    for (let x = startX; x <= endX; x += step) {
      const dist = Math.hypot(x - originX, y - originY);
      if (dist > maxDist) continue;
      const ratio = 1 - dist / maxDist;
      const r = maxRadius * ratio * ratio;
      if (r < 0.9) continue;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fillStyle: string,
  strokeStyle?: string,
  lineWidth = 2
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number
): number {
  if (!text) return 0;
  if (Math.abs(letterSpacing) < 0.05) {
    return ctx.measureText(text).width;
  }
  const chars = Array.from(text);
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += letterSpacing;
  }
  return total;
}

export function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  boxX: number,
  baselineY: number,
  boxWidth: number,
  align: CardTextAlign,
  letterSpacing: number,
  mode: 'fill' | 'stroke' = 'fill'
): void {
  if (!text) return;

  const totalW = measureTrackedText(ctx, text, letterSpacing);
  let startX = boxX;
  if (align === 'center') {
    startX = boxX + (boxWidth - totalW) / 2;
  } else if (align === 'right') {
    startX = boxX + boxWidth - totalW;
  }

  ctx.save();
  ctx.textAlign = 'left';

  if (Math.abs(letterSpacing) < 0.05) {
    if (mode === 'stroke') ctx.strokeText(text, startX, baselineY);
    else ctx.fillText(text, startX, baselineY);
    ctx.restore();
    return;
  }

  // Only split into characters when explicit letterSpacing is active and text has no ZWJ emojis
  if (text.includes('\u200d')) {
    if (mode === 'stroke') ctx.strokeText(text, startX, baselineY);
    else ctx.fillText(text, startX, baselineY);
    ctx.restore();
    return;
  }

  const chars = Array.from(text);
  let cursorX = startX;
  for (const ch of chars) {
    if (mode === 'stroke') ctx.strokeText(ch, cursorX, baselineY);
    else ctx.fillText(ch, cursorX, baselineY);
    cursorX += ctx.measureText(ch).width + letterSpacing;
  }
  ctx.restore();
}

export function drawMultilineTrackedText(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  boxX: number,
  topY: number,
  boxWidth: number,
  lineHeightPx: number,
  align: CardTextAlign,
  letterSpacing: number,
  mode: 'fill' | 'stroke' = 'fill'
): void {
  ctx.save();
  ctx.textBaseline = 'top';
  for (let i = 0; i < lines.length; i++) {
    drawTrackedText(
      ctx,
      lines[i],
      boxX,
      topY + i * lineHeightPx,
      boxWidth,
      align,
      letterSpacing,
      mode
    );
  }
  ctx.restore();
}

export function getAlignedX(
  boxX: number,
  boxWidth: number,
  itemWidth: number,
  align: CardTextAlign
): number {
  if (align === 'center') return boxX + (boxWidth - itemWidth) / 2;
  if (align === 'right') return boxX + boxWidth - itemWidth;
  return boxX;
}

export function drawSlangurWordmark(
  ctx: CanvasRenderingContext2D,
  box: LayoutBox,
  align: CardTextAlign,
  logoSize: CardLogoSize,
  textColor: string,
  dotColor: string,
  rightTag?: { text: string; color: string; monoFont: string }
): void {
  const fontSize = logoSize === 'sm' ? 30 : logoSize === 'lg' ? 46 : 38;
  ctx.save();
  ctx.font = `900 ${fontSize}px "Archivo Black", sans-serif`;
  ctx.textBaseline = 'middle';

  const baseText = 'slangur';
  const dotText = '.';
  const baseW = ctx.measureText(baseText).width;
  const dotW = ctx.measureText(dotText).width;
  const totalW = baseW + dotW;

  const centerY = box.y + box.height / 2;
  const startX =
    rightTag && align !== 'center'
      ? box.x
      : getAlignedX(box.x, box.width, totalW, align);

  ctx.textAlign = 'left';
  ctx.fillStyle = textColor;
  ctx.fillText(baseText, startX, centerY);

  ctx.fillStyle = dotColor;
  ctx.fillText(dotText, startX + baseW, centerY);

  if (rightTag && align !== 'center') {
    ctx.font = `600 18px ${rightTag.monoFont}`;
    ctx.fillStyle = rightTag.color;
    ctx.textAlign = 'right';
    ctx.fillText(rightTag.text, box.x + box.width, centerY + 1);
  }
  ctx.restore();
}

/**
 * Draws the creator @username and optional website URL in the footer safely,
 * auto-fitting very long usernames so they never collide with the website URL.
 */
export function drawCreatorFooter(
  ctx: CanvasRenderingContext2D,
  layout: ComputedCardLayout,
  content: CardContentData,
  customization: CardCustomization,
  options: {
    usernameColor: string;
    websiteColor: string;
    borderColor?: string;
    labelPrefix?: string;
  }
): void {
  const { footerBox, monoFontFamily, bodyFontFamily } = layout;
  const handle = `@${content.creatorUsername.replace(/^@+/, '')}`;
  const site = customization.showWebsite ? content.websiteUrl.trim() : '';

  ctx.save();

  if (options.borderColor) {
    ctx.strokeStyle = options.borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(footerBox.x, footerBox.y);
    ctx.lineTo(footerBox.x + footerBox.width, footerBox.y);
    ctx.stroke();
  }

  const centerY = footerBox.y + footerBox.height * 0.56;
  ctx.textBaseline = 'middle';

  // Measure website width first if displayed on the right
  let siteWidth = 0;
  if (site) {
    ctx.font = `600 21px ${monoFontFamily}`;
    siteWidth = ctx.measureText(site).width;
  }

  const maxHandleWidth = site
    ? Math.max(220, footerBox.width - siteWidth - 36)
    : footerBox.width;

  const prefixText = options.labelPrefix ? `${options.labelPrefix} ` : '';
  const fullHandleText = `${prefixText}${handle}`;

  let handleFontSize = 24;
  ctx.font = `700 ${handleFontSize}px ${bodyFontFamily}`;
  while (handleFontSize > 16 && ctx.measureText(fullHandleText).width > maxHandleWidth) {
    handleFontSize -= 1;
    ctx.font = `700 ${handleFontSize}px ${bodyFontFamily}`;
  }

  ctx.fillStyle = options.usernameColor;
  if (site) {
    ctx.textAlign = 'left';
    ctx.fillText(fullHandleText, footerBox.x, centerY);

    ctx.font = `600 21px ${monoFontFamily}`;
    ctx.fillStyle = options.websiteColor;
    ctx.textAlign = 'right';
    ctx.fillText(site, footerBox.x + footerBox.width, centerY);
  } else {
    ctx.textAlign =
      customization.textAlign === 'center'
        ? 'center'
        : customization.textAlign === 'right'
          ? 'right'
          : 'left';
    const xPos =
      customization.textAlign === 'center'
        ? footerBox.x + footerBox.width / 2
        : customization.textAlign === 'right'
          ? footerBox.x + footerBox.width
          : footerBox.x;
    ctx.fillText(fullHandleText, xPos, centerY);
  }

  ctx.restore();
}

/**
 * Renders the subtle secondary curiosity/engagement microcopy in the reserved
 * curiosity layout box, adapting typography and color cleanly to each template.
 */
export function drawCuriosityMicrocopy(
  ctx: CanvasRenderingContext2D,
  layout: ComputedCardLayout,
  customization: CardCustomization,
  options: {
    textColor: string;
    accentColor?: string;
    italic?: boolean;
    useMono?: boolean;
    dotPrefix?: boolean;
  }
): void {
  if (!layout.curiosity || layout.curiosity.lines.length === 0) return;

  const { box, lines, fontSize, lineHeightPx } = layout.curiosity;
  const family = options.useMono ? layout.monoFontFamily : layout.bodyFontFamily;
  const fontStyle = options.italic ? 'italic ' : '';
  const weight = options.useMono ? '600' : '500';

  ctx.save();
  ctx.font = `${fontStyle}${weight} ${fontSize}px ${family}`;
  ctx.fillStyle = options.textColor;
  ctx.textBaseline = 'top';

  if (options.dotPrefix && options.accentColor && lines.length === 1) {
    const lineText = lines[0];
    const lineW = measureTrackedText(ctx, lineText, 0.2);
    const dotGap = 14;
    const dotR = 3.5;
    const totalW = dotR * 2 + dotGap + lineW;

    if (totalW <= box.width) {
      const startX = getAlignedX(box.x, box.width, totalW, customization.textAlign);
      ctx.fillStyle = options.accentColor;
      ctx.beginPath();
      ctx.arc(startX + dotR, box.y + fontSize * 0.56, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = options.textColor;
      drawTrackedText(ctx, lineText, startX + dotR * 2 + dotGap, box.y, box.width, 'left', 0.2);
      ctx.restore();
      return;
    }
  }

  drawMultilineTrackedText(
    ctx,
    lines,
    box.x,
    box.y,
    box.width,
    lineHeightPx,
    customization.textAlign,
    0.2
  );
  ctx.restore();
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.trim().replace('#', '');
  let r = 0;
  let g = 0;
  let b = 0;
  if (cleaned.length === 3) {
    r = parseInt(cleaned[0] + cleaned[0], 16);
    g = parseInt(cleaned[1] + cleaned[1], 16);
    b = parseInt(cleaned[2] + cleaned[2], 16);
  } else if (cleaned.length === 6) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else {
    return `rgba(128,128,128,${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
