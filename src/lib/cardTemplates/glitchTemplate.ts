import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawMultilineTrackedText,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

/**
 * TEMPLATE 07 — THE GLITCH
 * Dark cyberpunk digital aesthetic.
 * STRICT LEGIBILITY RULE: Chromatic RGB split & horizontal glitch distortion are applied
 * EXCLUSIVELY to the slang title and decorative margin accents — meaning, origin, and
 * creator username remain 100% crisp, sharp, and undistorted.
 */
export const renderGlitchTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Subtle CRT horizontal scanline texture
  if (customization.showTexture) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let y = 0; y < height; y += 6) {
      ctx.fillRect(0, y, width, 2);
    }
    ctx.restore();
  }

  // 2. Cyberpunk decorative glitch bars in outer margins ONLY (never touching text areas)
  if (customization.showShapes) {
    ctx.save();
    const bars = [
      { x: 0, y: 120, w: 68, h: 6, color: '#FF2A85' },
      { x: 18, y: 132, w: 42, h: 4, color: customization.accentColor },
      { x: width - 92, y: height * 0.28, w: 92, h: 7, color: customization.accentColor },
      { x: width - 56, y: height * 0.28 + 12, w: 56, h: 4, color: '#FF2A85' },
      { x: 0, y: height - 180, w: 58, h: 5, color: customization.accentColor },
      { x: width - 74, y: height - 125, w: 74, h: 5, color: '#FF2A85' },
    ];
    for (const bar of bars) {
      ctx.fillStyle = hexToRgba(bar.color, 0.72);
      ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
    }

    // Precision HUD corner crosshairs
    ctx.strokeStyle = hexToRgba(customization.accentColor, 0.5);
    ctx.lineWidth = 2;
    const m = 34;
    const len = 28;
    // Top-left, top-right, bottom-left, bottom-right corners
    ctx.beginPath();
    ctx.moveTo(m, m + len);
    ctx.lineTo(m, m);
    ctx.lineTo(m + len, m);

    ctx.moveTo(width - m - len, m);
    ctx.lineTo(width - m, m);
    ctx.lineTo(width - m, m + len);

    ctx.moveTo(m, height - m - len);
    ctx.lineTo(m, height - m);
    ctx.lineTo(m + len, height - m);

    ctx.moveTo(width - m - len, height - m);
    ctx.lineTo(width - m, height - m);
    ctx.lineTo(width - m, height - m - len);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Outer terminal border
  if (customization.showBorders) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, width - 48, height - 48);
    ctx.restore();
  }

  // 4. Crisp Brand Mark
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor,
      {
        text: 'SYS://LEXICON.07',
        color: customization.accentColor,
        monoFont: layout.monoFontFamily,
      }
    );
  }

  // 5. Crisp Cyberpunk Category Tag
  if (layout.categoryBox) {
    ctx.save();
    const label = `[ ${content.category.toUpperCase()} ]`;
    ctx.font = `700 18px ${layout.monoFontFamily}`;
    const tw = ctx.measureText(label).width;
    const tx = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      tw,
      customization.textAlign
    );
    ctx.fillStyle = customization.accentColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tx, layout.categoryBox.y + layout.categoryBox.height / 2);
    ctx.restore();
  }

  // 6. Slang Title with controlled RGB Chromatic Glitch Split (Title ONLY)
  ctx.save();
  const titleWeight = customization.fontWeight === '400' ? '700' : customization.fontWeight;
  ctx.font = `${titleWeight} ${layout.title.fontSize}px ${layout.titleFontFamily}`;

  if (customization.showEffects) {
    // Cyan left offset channel
    ctx.fillStyle = hexToRgba(customization.accentColor, 0.85);
    drawMultilineTrackedText(
      ctx,
      layout.title.lines,
      layout.title.box.x - 5,
      layout.title.box.y - 2,
      layout.title.box.width,
      layout.title.lineHeightPx,
      customization.textAlign,
      customization.letterSpacing
    );

    // Magenta right offset channel
    ctx.fillStyle = 'rgba(255, 42, 133, 0.85)';
    drawMultilineTrackedText(
      ctx,
      layout.title.lines,
      layout.title.box.x + 5,
      layout.title.box.y + 2,
      layout.title.box.width,
      layout.title.lineHeightPx,
      customization.textAlign,
      customization.letterSpacing
    );
  }

  // Sharp crisp primary white title on top for maximum readability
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

  // Subtle decorative horizontal glitch slice line across divider (NOT across body text)
  if (customization.showEffects && layout.dividerY !== null) {
    ctx.fillStyle = customization.accentColor;
    ctx.fillRect(safeArea.x, layout.dividerY - 2, safeArea.width * 0.42, 3);
    ctx.fillStyle = '#FF2A85';
    ctx.fillRect(safeArea.x + safeArea.width * 0.46, layout.dividerY + 1, safeArea.width * 0.2, 3);
  }
  ctx.restore();

  // 7. Meaning Panel — 100% CRISP, UNDISTORTED LEGIBILITY
  const mb = layout.meaning.box;
  ctx.save();
  ctx.fillStyle = '#121520';
  ctx.fillRect(mb.x, mb.y, mb.width, mb.height);
  if (customization.showBorders) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(mb.x, mb.y, mb.width, mb.height);
    // Crisp cyan left accent bar
    ctx.fillStyle = customization.accentColor;
    ctx.fillRect(mb.x, mb.y, 5, mb.height);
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

  // 8. Optional Origin Panel — 100% CRISP, UNDISTORTED LEGIBILITY
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    ctx.fillStyle = '#0D1019';
    ctx.fillRect(ob.x, ob.y, ob.width, ob.height);
    if (customization.showBorders) {
      ctx.strokeStyle = hexToRgba('#FF2A85', 0.42);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ob.x, ob.y, ob.width, ob.height);
    }

    ctx.font = `700 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = '#FF2A85';
    ctx.textBaseline = 'top';
    const label = '> LOGGED USAGE';
    const lw = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 28, ob.width - 56, lw, customization.textAlign);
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

  // 8.5. Crisp Undistorted Curiosity Microcopy
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba(customization.secondaryTextColor, 0.88),
    accentColor: customization.accentColor,
    useMono: true,
    dotPrefix: true,
  });

  // 9. Crisp Undistorted Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: customization.primaryTextColor,
    websiteColor: customization.accentColor,
    borderColor: customization.showBorders ? 'rgba(255, 255, 255, 0.18)' : undefined,
  });
};
