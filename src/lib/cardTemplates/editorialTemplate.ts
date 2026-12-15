import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawDeterministicGrain,
  drawGridPattern,
  drawMultilineTrackedText,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

/**
 * TEMPLATE 01 — THE EDITORIAL
 * Print magazine layout, fine hairline framing, archival grain, generous negative space,
 * serif headline elegance, and disciplined typographic hierarchy.
 */
export const renderEditorialTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Subtle print paper grain & delicate grid
  if (customization.showTexture) {
    drawDeterministicGrain(ctx, width, height, customization.primaryTextColor, 1500, 0.045);
  }
  if (customization.showShapes) {
    drawGridPattern(ctx, width, height, 108, hexToRgba(customization.primaryTextColor, 0.04), 1);
  }

  // 2. Crisp editorial inset border frame
  if (customization.showBorders) {
    const framePad = layout.format.id === 'story' ? 42 : 34;
    ctx.save();
    ctx.strokeStyle = hexToRgba(customization.primaryTextColor, 0.22);
    ctx.lineWidth = 2;
    ctx.strokeRect(framePad, framePad, width - framePad * 2, height - framePad * 2);

    // Subtle vertical editorial folio mark in top-right outer corner
    if (customization.showShapes && layout.format.id === 'portrait') {
      ctx.fillStyle = customization.accentColor;
      ctx.fillRect(framePad, framePad, 44, 6);
    }
    ctx.restore();
  }

  // 3. Brand header / folio
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor,
      {
        text: 'LEXICON EDITION',
        color: hexToRgba(customization.secondaryTextColor, 0.8),
        monoFont: layout.monoFontFamily,
      }
    );

    if (customization.showBorders) {
      ctx.save();
      ctx.strokeStyle = hexToRgba(customization.primaryTextColor, 0.25);
      ctx.lineWidth = 1.5;
      const ruleY =
        customization.brandingPosition === 'top'
          ? layout.brandBox.y + layout.brandBox.height + 10
          : layout.brandBox.y - 10;
      ctx.beginPath();
      ctx.moveTo(safeArea.x, ruleY);
      ctx.lineTo(safeArea.x + safeArea.width, ruleY);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Category kicker
  if (layout.categoryBox) {
    ctx.save();
    const kicker = `№ 01  /  ${content.category.toUpperCase()}`;
    ctx.font = `600 19px ${layout.monoFontFamily}`;
    ctx.fillStyle = customization.accentColor;
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(kicker).width;
    const xPos = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      textW,
      customization.textAlign
    );
    ctx.textAlign = 'left';
    ctx.fillText(kicker, xPos, layout.categoryBox.y + layout.categoryBox.height / 2);
    ctx.restore();
  }

  // 5. Display Slang Title
  ctx.save();
  const titleWeight = customization.fontWeight === '400' ? '700' : customization.fontWeight;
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

  // 6. Editorial rule divider with accent flourish
  if (layout.dividerY !== null && customization.showShapes) {
    ctx.save();
    const y = layout.dividerY;
    ctx.strokeStyle = hexToRgba(customization.primaryTextColor, 0.22);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(safeArea.x, y);
    ctx.lineTo(safeArea.x + safeArea.width, y);
    ctx.stroke();

    const accentW = 76;
    const accentX = getAlignedX(safeArea.x, safeArea.width, accentW, customization.textAlign);
    ctx.fillStyle = customization.accentColor;
    ctx.fillRect(accentX, y - 2.5, accentW, 5);
    ctx.restore();
  }

  // 7. Meaning / Definition
  ctx.save();
  const bodyWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;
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
    Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.2))
  );
  ctx.restore();

  // 8. Optional Origin / Usage Pull-Quote
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    if (customization.showBorders) {
      ctx.fillStyle = customization.accentColor;
      const barX = customization.textAlign === 'right' ? ob.x + ob.width - 4 : ob.x;
      if (customization.textAlign !== 'center') {
        ctx.fillRect(barX, ob.y + 4, 4, ob.height - 8);
      } else {
        ctx.fillRect(ob.x + ob.width / 2 - 28, ob.y, 56, 3);
      }
    }

    ctx.font = `600 16px ${layout.monoFontFamily}`;
    ctx.fillStyle = hexToRgba(customization.secondaryTextColor, 0.85);
    ctx.textBaseline = 'top';
    const label = 'IN CONTEXT';
    const labelW = ctx.measureText(label).width;
    const labelX = getAlignedX(ob.x + 24, ob.width - 48, labelW, customization.textAlign);
    ctx.fillText(label, labelX, ob.y + 14);

    ctx.font = `italic 500 ${layout.origin.fontSize}px ${layout.bodyFontFamily}`;
    ctx.fillStyle = customization.secondaryTextColor;
    drawMultilineTrackedText(
      ctx,
      layout.origin.lines,
      ob.x + 24,
      ob.y + 44,
      ob.width - 48,
      layout.origin.lineHeightPx,
      customization.textAlign,
      0
    );
    ctx.restore();
  }

  // 8.5. Subtle Curiosity Microcopy
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba(customization.secondaryTextColor, 0.88),
    accentColor: customization.accentColor,
    italic: true,
    dotPrefix: true,
  });

  // 9. Creator Attribution Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: customization.primaryTextColor,
    websiteColor: customization.secondaryTextColor,
    borderColor: customization.showBorders
      ? hexToRgba(customization.primaryTextColor, 0.25)
      : undefined,
    labelPrefix: 'Coined by',
  });
};
