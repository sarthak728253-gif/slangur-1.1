import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawDotGrid,
  drawFourPointStar,
  drawMultilineTrackedText,
  drawRoundedRect,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

function drawDieCutBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  fill: string,
  textColor: string,
  angleRad: number,
  monoFont: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.font = `800 18px ${monoFont}`;
  const tw = ctx.measureText(text).width;
  const w = tw + 34;
  const h = 42;

  // Soft sticker drop shadow
  ctx.shadowColor = 'rgba(21, 21, 34, 0.16)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;

  // Thick white die-cut sticker halo
  drawRoundedRect(ctx, -w / 2 - 7, -h / 2 - 7, w + 14, h + 14, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = '#151522';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

/**
 * TEMPLATE 05 — THE STICKER
 * Playful Gen Z scrapbook aesthetic with dot-grid notebook texture, die-cut stickers,
 * hand-drawn squiggle doodles, layered white-bordered panels, and friendly hierarchy.
 */
export const renderStickerTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Notebook dot-grid background texture
  if (customization.showTexture) {
    drawDotGrid(ctx, width, height, 38, 2.2, hexToRgba(customization.primaryTextColor, 0.11));
  }

  // 2. Playful die-cut stickers & doodle shapes in outer margins (never overlapping text)
  if (customization.showShapes) {
    const topStickerY = layout.format.id === 'story' ? 132 : 86;
    const bottomStarY = layout.format.id === 'story' ? height - 145 : height - 58;

    drawDieCutBadge(
      ctx,
      width - 146,
      topStickerY,
      '100% REAL',
      '#F1F56A',
      '#151522',
      0.09,
      layout.monoFontFamily
    );
    drawDieCutBadge(
      ctx,
      152,
      topStickerY + 4,
      'SLANG DROP',
      '#8CCBFA',
      '#151522',
      -0.08,
      layout.monoFontFamily
    );

    drawFourPointStar(ctx, 68, bottomStarY, 18, 7, customization.accentColor, '#151522', 2);
    drawFourPointStar(ctx, width - 68, bottomStarY, 18, 7, '#A6DDAA', '#151522', 2);
  }

  // 3. Soft rounded scrapbook frame
  if (customization.showBorders) {
    ctx.save();
    drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 32);
    ctx.strokeStyle = hexToRgba(customization.primaryTextColor, 0.16);
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Brand sticker badge
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor
    );
  }

  // 5. Category sticker pill
  if (layout.categoryBox) {
    ctx.save();
    const label = `# ${content.category.toUpperCase()}`;
    ctx.font = `700 18px ${layout.monoFontFamily}`;
    const textW = ctx.measureText(label).width;
    const pillW = textW + 34;
    const pillH = 38;
    const px = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      pillW,
      customization.textAlign
    );
    const py = layout.categoryBox.y + (layout.categoryBox.height - pillH) / 2;

    if (customization.showEffects) {
      drawRoundedRect(ctx, px + 4, py + 4, pillW, pillH, 19);
      ctx.fillStyle = '#151522';
      ctx.fill();
    }
    drawRoundedRect(ctx, px, py, pillW, pillH, 19);
    ctx.fillStyle = customization.accentColor;
    ctx.fill();
    ctx.strokeStyle = '#151522';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + pillW / 2, py + pillH / 2 + 1);
    ctx.restore();
  }

  // 6. Playful Sticker Title with white die-cut outline
  ctx.save();
  const titleWeight = customization.fontWeight === '400' ? '700' : customization.fontWeight;
  ctx.font = `${titleWeight} ${layout.title.fontSize}px ${layout.titleFontFamily}`;
  if (customization.showEffects) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 14;
    drawMultilineTrackedText(
      ctx,
      layout.title.lines,
      layout.title.box.x,
      layout.title.box.y,
      layout.title.box.width,
      layout.title.lineHeightPx,
      customization.textAlign,
      customization.letterSpacing,
      'stroke'
    );
  }
  ctx.fillStyle = customization.primaryTextColor;
  drawMultilineTrackedText(
    ctx,
    layout.title.lines,
    layout.title.box.x,
    layout.title.box.y,
    layout.title.box.width,
    layout.title.lineHeightPx,
    customization.textAlign,
    customization.letterSpacing
  );

  // Hand-drawn wavy squiggle underline
  if (customization.showShapes && layout.dividerY !== null) {
    const sqW = Math.min(240, safeArea.width * 0.45);
    const startX = getAlignedX(safeArea.x, safeArea.width, sqW, customization.textAlign);
    const y = layout.dividerY;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    const waves = 6;
    const seg = sqW / waves;
    for (let i = 0; i < waves; i++) {
      const cpX = startX + i * seg + seg / 2;
      const cpY = y + (i % 2 === 0 ? -9 : 9);
      const endX = startX + (i + 1) * seg;
      ctx.quadraticCurveTo(cpX, cpY, endX, y);
    }
    ctx.strokeStyle = customization.accentColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();

  // 7. Layered Die-Cut Sticker Meaning Card
  const mb = layout.meaning.box;
  ctx.save();
  if (customization.showEffects) {
    drawRoundedRect(ctx, mb.x + 8, mb.y + 8, mb.width, mb.height, 26);
    ctx.fillStyle = '#A6DDAA';
    ctx.fill();
    ctx.strokeStyle = '#151522';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  drawRoundedRect(ctx, mb.x, mb.y, mb.width, mb.height, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (customization.showBorders) {
    ctx.strokeStyle = '#151522';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  // Cute translucent tape strip at top center of card
  if (customization.showShapes) {
    ctx.save();
    ctx.translate(mb.x + mb.width / 2, mb.y);
    ctx.rotate(-0.04);
    ctx.fillStyle = hexToRgba('#F1F56A', 0.88);
    ctx.fillRect(-58, -11, 116, 22);
    ctx.strokeStyle = hexToRgba('#151522', 0.25);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-58, -11, 116, 22);
    ctx.restore();
  }

  const bodyWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;
  ctx.font = `${bodyWeight} ${layout.meaning.fontSize}px ${layout.bodyFontFamily}`;
  ctx.fillStyle = customization.primaryTextColor;
  drawMultilineTrackedText(
    ctx,
    layout.meaning.lines,
    mb.x + 38,
    mb.y + 30,
    mb.width - 76,
    layout.meaning.lineHeightPx,
    customization.textAlign,
    Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.2))
  );
  ctx.restore();

  // 8. Optional Origin Sticky Note
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    drawRoundedRect(ctx, ob.x, ob.y, ob.width, ob.height, 20);
    ctx.fillStyle = '#FFF7D1';
    ctx.fill();
    if (customization.showBorders) {
      ctx.strokeStyle = '#151522';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.font = `700 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = customization.accentColor;
    ctx.textBaseline = 'top';
    const label = 'GROUP CHAT RECEIPT';
    const lw = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 30, ob.width - 60, lw, customization.textAlign);
    ctx.fillText(label, lx, ob.y + 18);

    ctx.font = `500 ${layout.origin.fontSize}px ${layout.bodyFontFamily}`;
    ctx.fillStyle = customization.secondaryTextColor;
    drawMultilineTrackedText(
      ctx,
      layout.origin.lines,
      ob.x + 30,
      ob.y + 48,
      ob.width - 60,
      layout.origin.lineHeightPx,
      customization.textAlign,
      0
    );
    ctx.restore();
  }

  // 8.5. Subtle Curiosity Microcopy
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba(customization.secondaryTextColor, 0.9),
    accentColor: customization.accentColor,
    dotPrefix: true,
  });

  // 9. Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: customization.primaryTextColor,
    websiteColor: customization.secondaryTextColor,
    borderColor: customization.showBorders
      ? hexToRgba(customization.primaryTextColor, 0.2)
      : undefined,
  });
};
