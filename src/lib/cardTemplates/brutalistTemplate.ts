import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawGridPattern,
  drawMultilineTrackedText,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

/**
 * TEMPLATE 04 — THE BRUTALIST
 * High-contrast neo-brutalist graphic poster with bold geometric blocks, sharp corners,
 * thick black outlines, hard offset drop shadows, and oversized display typography.
 */
export const renderBrutalistTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Architectural blueprint grid texture
  if (customization.showTexture) {
    drawGridPattern(ctx, width, height, 60, hexToRgba(customization.primaryTextColor, 0.08), 1.5);
  }

  // 2. Asymmetric bold geometric poster accents
  if (customization.showShapes) {
    ctx.save();
    // Bold vertical accent strip along the right outer edge
    ctx.fillStyle = customization.accentColor;
    ctx.fillRect(width - 42, 0, 42, height);
    ctx.fillStyle = customization.primaryTextColor;
    ctx.fillRect(width - 46, 0, 4, height);

    // Bold diagonal hazard corner stripe in top-left corner
    ctx.fillStyle = customization.primaryTextColor;
    ctx.fillRect(0, 0, 120, 18);
    ctx.restore();
  }

  // 3. Thick brutalist border frame
  if (customization.showBorders) {
    ctx.save();
    ctx.strokeStyle = customization.primaryTextColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, width - (customization.showShapes ? 86 : 48), height - 48);
    ctx.restore();
  }

  // 4. Brand stamp
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor,
      {
        text: 'ARCHIVE // RAW',
        color: customization.primaryTextColor,
        monoFont: layout.monoFontFamily,
      }
    );
  }

  // 5. Hard-edged category block stamp
  if (layout.categoryBox) {
    ctx.save();
    const label = content.category.toUpperCase();
    ctx.font = `700 18px ${layout.monoFontFamily}`;
    const textW = ctx.measureText(label).width;
    const boxW = textW + 30;
    const boxH = 38;
    const bx = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      boxW,
      customization.textAlign
    );
    const by = layout.categoryBox.y + (layout.categoryBox.height - boxH) / 2;

    if (customization.showEffects) {
      ctx.fillStyle = customization.accentColor;
      ctx.fillRect(bx + 6, by + 6, boxW, boxH);
    }
    ctx.fillStyle = customization.primaryTextColor;
    ctx.fillRect(bx, by, boxW, boxH);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 1);
    ctx.restore();
  }

  // 6. Oversized Display Slang Title with bold accent highlight bar
  ctx.save();
  if (customization.showShapes) {
    const stripeH = Math.min(26, layout.title.lineHeightPx * 0.3);
    ctx.fillStyle = customization.accentColor;
    const firstLineY = layout.title.box.y + layout.title.lineHeightPx - stripeH;
    const stripeW = Math.min(layout.title.box.width, layout.title.maxLineWidth + 24);
    const sx = getAlignedX(layout.title.box.x, layout.title.box.width, stripeW, customization.textAlign);
    ctx.fillRect(sx, firstLineY, stripeW, stripeH);
  }

  ctx.font = `900 ${layout.title.fontSize}px ${layout.titleFontFamily}`;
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
  ctx.restore();

  // 7. High-contrast Brutalist Meaning Slab with hard offset shadow
  const mb = layout.meaning.box;
  ctx.save();
  if (customization.showEffects) {
    ctx.fillStyle = customization.primaryTextColor;
    ctx.fillRect(mb.x + 12, mb.y + 12, mb.width, mb.height);
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(mb.x, mb.y, mb.width, mb.height);

  if (customization.showBorders) {
    ctx.strokeStyle = customization.primaryTextColor;
    ctx.lineWidth = 5;
    ctx.strokeRect(mb.x, mb.y, mb.width, mb.height);
  }

  const bodyWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;
  ctx.font = `${bodyWeight} ${layout.meaning.fontSize}px ${layout.bodyFontFamily}`;
  ctx.fillStyle = '#080808';
  drawMultilineTrackedText(
    ctx,
    layout.meaning.lines,
    mb.x + 36,
    mb.y + 30,
    mb.width - 72,
    layout.meaning.lineHeightPx,
    customization.textAlign,
    Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.2))
  );
  ctx.restore();

  // 8. Optional Origin Block (inverted brutalist black slab)
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    if (customization.showEffects) {
      ctx.fillStyle = customization.accentColor;
      ctx.fillRect(ob.x + 8, ob.y + 8, ob.width, ob.height);
    }
    ctx.fillStyle = customization.primaryTextColor;
    ctx.fillRect(ob.x, ob.y, ob.width, ob.height);

    ctx.font = `700 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = '#F1F56A';
    ctx.textBaseline = 'top';
    const label = 'EXAMPLE //';
    const lw = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 28, ob.width - 56, lw, customization.textAlign);
    ctx.fillText(label, lx, ob.y + 18);

    ctx.font = `500 ${layout.origin.fontSize}px ${layout.bodyFontFamily}`;
    ctx.fillStyle = '#FFFFFF';
    drawMultilineTrackedText(
      ctx,
      layout.origin.lines,
      ob.x + 28,
      ob.y + 48,
      ob.width - 56,
      layout.origin.lineHeightPx,
      customization.textAlign,
      0
    );
    ctx.restore();
  }

  // 8.5. Subtle Curiosity Microcopy
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba(customization.primaryTextColor, 0.84),
    accentColor: customization.accentColor,
    useMono: true,
    dotPrefix: true,
  });

  // 9. Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: customization.primaryTextColor,
    websiteColor: customization.primaryTextColor,
    borderColor: customization.showBorders ? customization.primaryTextColor : undefined,
  });

  void safeArea;
};
