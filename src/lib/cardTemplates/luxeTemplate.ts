import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawDeterministicGrain,
  drawFourPointStar,
  drawMultilineTrackedText,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

/**
 * TEMPLATE 06 — THE LUXE
 * Quiet-luxury editorial monograph: warm cream/sand palette, fine double-hairline
 * framing, delicate ornamental corner points, graceful serif typography, generous air.
 */
export const renderLuxeTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Subtle woven linen / fine paper texture
  if (customization.showTexture) {
    drawDeterministicGrain(ctx, width, height, customization.accentColor, 1700, 0.055);
  }

  // 2. Refined double-hairline gallery frame with corner diamond ornaments
  if (customization.showBorders) {
    const outer = 36;
    const inner = 48;
    ctx.save();
    ctx.strokeStyle = hexToRgba(customization.accentColor, 0.45);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(outer, outer, width - outer * 2, height - outer * 2);

    ctx.strokeStyle = hexToRgba(customization.accentColor, 0.25);
    ctx.lineWidth = 1;
    ctx.strokeRect(inner, inner, width - inner * 2, height - inner * 2);

    if (customization.showShapes) {
      const pts = [
        [outer, outer],
        [width - outer, outer],
        [outer, height - outer],
        [width - outer, height - outer],
      ];
      for (const [cx, cy] of pts) {
        drawFourPointStar(ctx, cx, cy, 8, 3, customization.accentColor);
      }
    }
    ctx.restore();
  }

  // 3. Understated Brand Wordmark
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor,
      {
        text: 'MONOGRAPH',
        color: customization.accentColor,
        monoFont: layout.monoFontFamily,
      }
    );
  }

  // 4. Refined spaced-caps category header
  if (layout.categoryBox) {
    ctx.save();
    const label = content.category.toUpperCase().split('').join(' ');
    ctx.font = `600 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = customization.accentColor;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    const xPos = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      tw,
      customization.textAlign
    );
    ctx.textAlign = 'left';
    ctx.fillText(label, xPos, layout.categoryBox.y + layout.categoryBox.height / 2);
    ctx.restore();
  }

  // 5. Graceful Serif Display Slang Title
  ctx.save();
  const titleWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;
  ctx.font = `${titleWeight} ${layout.title.fontSize}px ${layout.titleFontFamily}`;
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

  // 6. Minimal Ornamental Rule with center star
  if (layout.dividerY !== null && customization.showShapes) {
    ctx.save();
    const y = layout.dividerY;
    const ruleW = Math.min(280, safeArea.width * 0.45);
    const rx = getAlignedX(safeArea.x, safeArea.width, ruleW, customization.textAlign);
    const midX = rx + ruleW / 2;

    ctx.strokeStyle = hexToRgba(customization.accentColor, 0.55);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(rx, y);
    ctx.lineTo(midX - 18, y);
    ctx.moveTo(midX + 18, y);
    ctx.lineTo(rx + ruleW, y);
    ctx.stroke();

    drawFourPointStar(ctx, midX, y, 8, 2.5, customization.accentColor);
    ctx.restore();
  }

  // 7. Meaning / Definition (serene, breathable, unboxed luxury typography)
  ctx.save();
  const bodyWeight = customization.fontWeight === '900' ? '500' : customization.fontWeight;
  ctx.font = `${bodyWeight} ${layout.meaning.fontSize}px ${layout.bodyFontFamily}`;
  ctx.fillStyle = customization.primaryTextColor;
  drawMultilineTrackedText(
    ctx,
    layout.meaning.lines,
    layout.meaning.box.x + 12,
    layout.meaning.box.y + 14,
    layout.meaning.box.width - 24,
    layout.meaning.lineHeightPx,
    customization.textAlign,
    Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.15))
  );
  ctx.restore();

  // 8. Optional Origin Note
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    if (customization.showBorders) {
      ctx.fillStyle = hexToRgba(customization.accentColor, 0.08);
      ctx.fillRect(ob.x, ob.y, ob.width, ob.height);
      ctx.strokeStyle = hexToRgba(customization.accentColor, 0.3);
      ctx.lineWidth = 1;
      ctx.strokeRect(ob.x, ob.y, ob.width, ob.height);
    }

    ctx.font = `600 14px ${layout.monoFontFamily}`;
    ctx.fillStyle = customization.accentColor;
    ctx.textBaseline = 'top';
    const label = 'EXCERPT';
    const lw = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 26, ob.width - 52, lw, customization.textAlign);
    ctx.fillText(label, lx, ob.y + 16);

    ctx.font = `italic 500 ${layout.origin.fontSize}px ${layout.bodyFontFamily}`;
    ctx.fillStyle = customization.secondaryTextColor;
    drawMultilineTrackedText(
      ctx,
      layout.origin.lines,
      ob.x + 26,
      ob.y + 44,
      ob.width - 52,
      layout.origin.lineHeightPx,
      customization.textAlign,
      0
    );
    ctx.restore();
  }

  // 8.5. Subtle Curiosity Microcopy
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba(customization.secondaryTextColor, 0.85),
    accentColor: customization.accentColor,
    italic: true,
  });

  // 9. Refined Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: customization.primaryTextColor,
    websiteColor: customization.accentColor,
    borderColor: customization.showBorders
      ? hexToRgba(customization.accentColor, 0.35)
      : undefined,
    labelPrefix: 'Curated by',
  });
};
