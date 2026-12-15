import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawFourPointStar,
  drawMultilineTrackedText,
  drawRoundedRect,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

/**
 * TEMPLATE 03 — THE Y2K
 * Retro-futuristic chrome & glossy pastel aesthetic with orbital rings,
 * metallic sheen highlights, chrome stars, and frosted candy-glass containers.
 */
export const renderY2kTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;
  const { safeArea } = layout;

  // 1. Soft holographic specular gloss blobs
  if (customization.showEffects) {
    ctx.save();
    const orb1 = ctx.createRadialGradient(width * 0.2, height * 0.22, 10, width * 0.2, height * 0.22, 340);
    orb1.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
    orb1.addColorStop(0.55, hexToRgba(customization.accentColor, 0.16));
    orb1.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, width, height);

    const orb2 = ctx.createRadialGradient(width * 0.84, height * 0.82, 10, width * 0.84, height * 0.82, 360);
    orb2.addColorStop(0, 'rgba(130, 224, 255, 0.55)');
    orb2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 2. Retro-futuristic orbital ellipse & chrome sparkles
  if (customization.showShapes) {
    ctx.save();
    ctx.translate(width / 2, height * 0.36);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, width * 0.44, 150, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const topStarY = layout.format.id === 'story' ? 148 : 118;
    const midStarY = layout.format.id === 'story' ? height - 340 : height - 220;
    drawFourPointStar(ctx, width - 104, topStarY, 34, 10, '#FFFFFF', customization.accentColor, 2.5);
    drawFourPointStar(ctx, 104, topStarY + 10, 22, 7, customization.accentColor, '#FFFFFF', 2);
    drawFourPointStar(ctx, width - 96, midStarY, 20, 6, '#FFFFFF', '#4D79FF', 1.8);
  }

  // 3. Metallic chrome window card frame
  if (customization.showBorders) {
    const pad = 34;
    ctx.save();
    drawRoundedRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 36);
    const chromeBorder = ctx.createLinearGradient(pad, pad, width - pad, height - pad);
    chromeBorder.addColorStop(0, '#FFFFFF');
    chromeBorder.addColorStop(0.3, '#A6B8FF');
    chromeBorder.addColorStop(0.55, '#FFFFFF');
    chromeBorder.addColorStop(0.8, hexToRgba(customization.accentColor, 0.75));
    chromeBorder.addColorStop(1, '#FFFFFF');
    ctx.strokeStyle = chromeBorder;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Inner thin white specular edge
    drawRoundedRect(ctx, pad + 7, pad + 7, width - (pad + 7) * 2, height - (pad + 7) * 2, 30);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Brand wordmark
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      customization.primaryTextColor,
      customization.accentColor,
      {
        text: '★ Y2K.EDITION',
        color: customization.secondaryTextColor,
        monoFont: layout.monoFontFamily,
      }
    );
  }

  // 5. Glossy chrome pill badge for category
  if (layout.categoryBox) {
    ctx.save();
    const label = `✦ ${content.category.toUpperCase()} ✦`;
    ctx.font = `700 17px ${layout.monoFontFamily}`;
    const textW = ctx.measureText(label).width;
    const pillW = textW + 40;
    const pillH = 38;
    const pillX = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      pillW,
      customization.textAlign
    );
    const pillY = layout.categoryBox.y + (layout.categoryBox.height - pillH) / 2;

    const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
    pillGrad.addColorStop(0, '#FFFFFF');
    pillGrad.addColorStop(0.48, '#EAF0FF');
    pillGrad.addColorStop(0.52, '#CFD9FF');
    pillGrad.addColorStop(1, '#F5E6FF');

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 19);
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.strokeStyle = hexToRgba(customization.primaryTextColor, 0.22);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = customization.primaryTextColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 1);
    ctx.restore();
  }

  // 6. Playful Y2K Title with controlled chrome depth shadow
  ctx.save();
  const titleWeight = customization.fontWeight === '400' ? '700' : customization.fontWeight;
  ctx.font = `${titleWeight} ${layout.title.fontSize}px ${layout.titleFontFamily}`;

  if (customization.showEffects) {
    // Soft metallic offset extrusion
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    drawMultilineTrackedText(
      ctx,
      layout.title.lines,
      layout.title.box.x - 3,
      layout.title.box.y - 3,
      layout.title.box.width,
      layout.title.lineHeightPx,
      customization.textAlign,
      customization.letterSpacing
    );

    ctx.fillStyle = hexToRgba(customization.accentColor, 0.45);
    drawMultilineTrackedText(
      ctx,
      layout.title.lines,
      layout.title.box.x + 5,
      layout.title.box.y + 5,
      layout.title.box.width,
      layout.title.lineHeightPx,
      customization.textAlign,
      customization.letterSpacing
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
  ctx.restore();

  // 7. Frosted Glossy Meaning Panel
  const mb = layout.meaning.box;
  ctx.save();
  drawRoundedRect(ctx, mb.x, mb.y, mb.width, mb.height, 28);
  const cardGrad = ctx.createLinearGradient(mb.x, mb.y, mb.x, mb.y + mb.height);
  cardGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
  cardGrad.addColorStop(1, 'rgba(244, 248, 255, 0.72)');
  ctx.fillStyle = cardGrad;
  ctx.fill();

  if (customization.showEffects) {
    // Subtle top glossy reflection bar
    drawRoundedRect(ctx, mb.x + 14, mb.y + 8, mb.width - 28, Math.min(28, mb.height * 0.22), 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
  }

  if (customization.showBorders) {
    drawRoundedRect(ctx, mb.x, mb.y, mb.width, mb.height, 28);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();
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

  // 8. Optional Origin Bubble
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    drawRoundedRect(ctx, ob.x, ob.y, ob.width, ob.height, 22);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fill();
    if (customization.showBorders) {
      ctx.strokeStyle = hexToRgba(customization.accentColor, 0.55);
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.font = `700 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = customization.accentColor;
    ctx.textBaseline = 'top';
    const label = '★ REAL-LIFE USAGE';
    const labelW = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 30, ob.width - 60, labelW, customization.textAlign);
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
    websiteColor: customization.accentColor,
    borderColor: customization.showBorders ? 'rgba(255, 255, 255, 0.85)' : undefined,
  });

  void safeArea;
};
