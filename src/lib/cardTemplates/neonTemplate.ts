import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawGridPattern,
  drawMultilineTrackedText,
  drawRoundedRect,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

/**
 * TEMPLATE 02 — THE NEON
 * Dark futuristic internet culture with electric ambient blooms, translucent dark glass
 * panels, crisp neon borders, and controlled glow that preserves body text legibility.
 */
export const renderNeonTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Ambient neon radial glows
  if (customization.showEffects) {
    ctx.save();
    const g1 = ctx.createRadialGradient(width * 0.18, height * 0.18, 20, width * 0.18, height * 0.18, width * 0.65);
    g1.addColorStop(0, hexToRgba(customization.accentColor, 0.34));
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    const g2 = ctx.createRadialGradient(width * 0.85, height * 0.78, 20, width * 0.85, height * 0.78, width * 0.6);
    g2.addColorStop(0, 'rgba(0, 212, 255, 0.24)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 2. Subtle dark synth grid
  if (customization.showTexture) {
    drawGridPattern(ctx, width, height, 72, hexToRgba(customization.accentColor, 0.08), 1);
  }

  // 3. Decorative futuristic corner accents
  if (customization.showShapes) {
    ctx.save();
    ctx.strokeStyle = hexToRgba('#00E5FF', 0.45);
    ctx.lineWidth = 2.5;
    const m = 40;
    const arm = 36;
    // Top-left & bottom-right L brackets
    ctx.beginPath();
    ctx.moveTo(m, m + arm);
    ctx.lineTo(m, m);
    ctx.lineTo(m + arm, m);
    ctx.moveTo(width - m, height - m - arm);
    ctx.lineTo(width - m, height - m);
    ctx.lineTo(width - m - arm, height - m);
    ctx.stroke();

    // Subtle concentric neon rings in top-right margin
    ctx.strokeStyle = hexToRgba(customization.accentColor, 0.25);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width - 110, 120, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width - 110, 120, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Glowing perimeter frame
  if (customization.showBorders) {
    ctx.save();
    drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 24);
    ctx.strokeStyle = hexToRgba(customization.accentColor, 0.55);
    ctx.lineWidth = 2.5;
    if (customization.showEffects) {
      ctx.shadowColor = customization.accentColor;
      ctx.shadowBlur = 16;
    }
    ctx.stroke();
    ctx.restore();
  }

  // 5. Brand mark
  if (layout.brandBox) {
    ctx.save();
    if (customization.showEffects) {
      ctx.shadowColor = customization.accentColor;
      ctx.shadowBlur = 12;
    }
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor,
      {
        text: 'LIVE // LEXICON',
        color: '#00E5FF',
        monoFont: layout.monoFontFamily,
      }
    );
    ctx.restore();
  }

  // 6. Glowing neon category pill
  if (layout.categoryBox) {
    ctx.save();
    const label = content.category.toUpperCase();
    ctx.font = `700 17px ${layout.monoFontFamily}`;
    const labelW = ctx.measureText(label).width;
    const pillW = labelW + 34;
    const pillH = 36;
    const pillX = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      pillW,
      customization.textAlign
    );
    const pillY = layout.categoryBox.y + (layout.categoryBox.height - pillH) / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 18);
    ctx.fillStyle = hexToRgba(customization.accentColor, 0.2);
    ctx.fill();
    ctx.strokeStyle = customization.accentColor;
    ctx.lineWidth = 2;
    if (customization.showEffects) {
      ctx.shadowColor = customization.accentColor;
      ctx.shadowBlur = 10;
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 1);
    ctx.restore();
  }

  // 7. Slang Title with controlled neon bloom
  ctx.save();
  const titleWeight = customization.fontWeight === '400' ? '700' : customization.fontWeight;
  ctx.font = `${titleWeight} ${layout.title.fontSize}px ${layout.titleFontFamily}`;
  if (customization.showEffects) {
    ctx.shadowColor = customization.accentColor;
    ctx.shadowBlur = 24;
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
  // Crisp top pass for razor-sharp edges
  ctx.shadowBlur = 0;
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

  // 8. Glassmorphic Meaning Panel (zero text glow so copy stays crystal clear)
  const mb = layout.meaning.box;
  ctx.save();
  drawRoundedRect(ctx, mb.x, mb.y, mb.width, mb.height, 20);
  ctx.fillStyle = 'rgba(14, 12, 34, 0.72)';
  ctx.fill();
  if (customization.showBorders) {
    const borderGrad = ctx.createLinearGradient(mb.x, mb.y, mb.x + mb.width, mb.y + mb.height);
    borderGrad.addColorStop(0, hexToRgba(customization.accentColor, 0.85));
    borderGrad.addColorStop(1, 'rgba(0, 229, 255, 0.65)');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const bodyWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;
  ctx.font = `${bodyWeight} ${layout.meaning.fontSize}px ${layout.bodyFontFamily}`;
  ctx.fillStyle = customization.primaryTextColor;
  drawMultilineTrackedText(
    ctx,
    layout.meaning.lines,
    mb.x + 34,
    mb.y + 28,
    mb.width - 68,
    layout.meaning.lineHeightPx,
    customization.textAlign,
    Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.2))
  );
  ctx.restore();

  // 9. Optional Origin / Usage Panel
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    drawRoundedRect(ctx, ob.x, ob.y, ob.width, ob.height, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    if (customization.showBorders) {
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.font = `700 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = '#00E5FF';
    ctx.textBaseline = 'top';
    const label = '// SIGNAL EXAMPLE';
    const labelW = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 28, ob.width - 56, labelW, customization.textAlign);
    ctx.fillText(label, lx, ob.y + 18);

    ctx.font = `500 ${layout.origin.fontSize}px ${layout.bodyFontFamily}`;
    ctx.fillStyle = customization.secondaryTextColor;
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

  // 9.5. Subtle Curiosity Microcopy (crisp, zero blur)
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba(customization.secondaryTextColor, 0.88),
    accentColor: '#00E5FF',
    dotPrefix: true,
  });

  // 10. Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: customization.primaryTextColor,
    websiteColor: '#00E5FF',
    borderColor: customization.showBorders
      ? hexToRgba(customization.accentColor, 0.4)
      : undefined,
  });

  void safeArea;
};
