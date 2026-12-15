import {
  drawCreatorFooter,
  drawCuriosityMicrocopy,
  drawHalftoneCorner,
  drawMultilineTrackedText,
  drawRoundedRect,
  drawSlangurWordmark,
  getAlignedX,
  hexToRgba,
  TemplateRenderer,
} from './drawPrimitives';

function drawComicStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number,
  fill: string,
  stroke: string
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / spikes;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

/**
 * TEMPLATE 08 — THE POP
 * Vibrant pop-art comic panel: Ben-Day halftone corners, bold ink panel border,
 * comic starburst emblem, outlined punchy display title, and an authentic comic
 * speech bubble housing the slang definition.
 */
export const renderPopTemplate: TemplateRenderer = ({
  ctx,
  content,
  customization,
  layout,
}) => {
  const { width, height } = layout.format;

  // 1. Vibrant Ben-Day halftone comic dots in opposite corners
  if (customization.showTexture) {
    drawHalftoneCorner(
      ctx,
      width,
      0,
      540,
      24,
      9.5,
      hexToRgba(customization.accentColor, 0.45),
      width,
      height
    );
    drawHalftoneCorner(
      ctx,
      0,
      height,
      500,
      24,
      9,
      hexToRgba('#00B4FF', 0.35),
      width,
      height
    );
  }

  // 2. Decorative comic starburst badge in top-right outer corner
  if (customization.showShapes) {
    const burstY = layout.format.id === 'story' ? 140 : 104;
    drawComicStarburst(ctx, width - 108, burstY, 12, 68, 44, customization.accentColor, '#0B0B0B');
    ctx.save();
    ctx.font = `900 18px ${layout.monoFontFamily}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(width - 108, burstY);
    ctx.rotate(0.14);
    ctx.fillText('POW!', 0, 1);
    ctx.restore();
  }

  // 3. Thick comic book panel frame
  if (customization.showBorders) {
    ctx.save();
    ctx.strokeStyle = '#0B0B0B';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, width - 48, height - 48);
    ctx.restore();
  }

  // 4. Brand Header
  if (layout.brandBox) {
    drawSlangurWordmark(
      ctx,
      layout.brandBox,
      customization.textAlign,
      customization.logoSize,
      '#0B0B0B',
      customization.accentColor
    );
  }

  // 5. Comic Caption Box for Category
  if (layout.categoryBox) {
    ctx.save();
    const label = `ISSUE: ${content.category.toUpperCase()}`;
    ctx.font = `800 18px ${layout.monoFontFamily}`;
    const tw = ctx.measureText(label).width;
    const bw = tw + 30;
    const bh = 38;
    const bx = getAlignedX(
      layout.categoryBox.x,
      layout.categoryBox.width,
      bw,
      customization.textAlign
    );
    const by = layout.categoryBox.y + (layout.categoryBox.height - bh) / 2;

    if (customization.showEffects) {
      ctx.fillStyle = '#0B0B0B';
      ctx.fillRect(bx + 5, by + 5, bw, bh);
    }
    ctx.fillStyle = '#00D1FF';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#0B0B0B';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.fillStyle = '#0B0B0B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 1);
    ctx.restore();
  }

  // 6. Bold Pop-Art Comic Title with hard drop shadow & ink outline
  ctx.save();
  const titleWeight = customization.titleFontId === 'bangers' ? '400' : '900';
  ctx.font = `${titleWeight} ${layout.title.fontSize}px ${layout.titleFontFamily}`;
  ctx.lineJoin = 'round';

  if (customization.showEffects) {
    // Hard comic offset block shadow
    ctx.fillStyle = '#0B0B0B';
    drawMultilineTrackedText(
      ctx,
      layout.title.lines,
      layout.title.box.x + 7,
      layout.title.box.y + 7,
      layout.title.box.width,
      layout.title.lineHeightPx,
      customization.textAlign,
      customization.letterSpacing
    );

    ctx.strokeStyle = '#0B0B0B';
    ctx.lineWidth = 10;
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

  ctx.fillStyle = customization.showEffects ? '#FFFFFF' : customization.primaryTextColor;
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

  // 7. Authentic Comic Speech Bubble Meaning Container
  const mb = layout.meaning.box;
  const bubbleH = mb.height - 24; // reserve 24px at bottom for speech pointer tail
  const tailX = mb.x + Math.min(120, mb.width * 0.22);

  ctx.save();
  // Hard comic shadow beneath bubble
  if (customization.showEffects) {
    drawRoundedRect(ctx, mb.x + 10, mb.y + 10, mb.width, bubbleH, 30);
    ctx.fillStyle = '#0B0B0B';
    ctx.fill();
  }

  // Speech bubble main body
  drawRoundedRect(ctx, mb.x, mb.y, mb.width, bubbleH, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (customization.showBorders) {
    ctx.strokeStyle = '#0B0B0B';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Speech pointer tail
  if (customization.showShapes) {
    ctx.beginPath();
    ctx.moveTo(tailX, mb.y + bubbleH - 4);
    ctx.lineTo(tailX - 24, mb.y + bubbleH + 22);
    ctx.lineTo(tailX + 34, mb.y + bubbleH - 4);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    if (customization.showBorders) {
      ctx.strokeStyle = '#0B0B0B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(tailX, mb.y + bubbleH - 1);
      ctx.lineTo(tailX - 24, mb.y + bubbleH + 22);
      ctx.lineTo(tailX + 34, mb.y + bubbleH - 1);
      ctx.stroke();
      // Cover seam cleanly
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(tailX - 2, mb.y + bubbleH - 8, 36, 10);
    }
  }

  // Meaning text cleanly centered inside speech bubble
  const bodyWeight = customization.fontWeight === '900' ? '700' : customization.fontWeight;
  ctx.font = `${bodyWeight} ${layout.meaning.fontSize}px ${layout.bodyFontFamily}`;
  ctx.fillStyle = '#0B0B0B';
  drawMultilineTrackedText(
    ctx,
    layout.meaning.lines,
    mb.x + 44,
    mb.y + 34,
    mb.width - 88,
    layout.meaning.lineHeightPx,
    customization.textAlign,
    Math.max(-0.5, Math.min(2, customization.letterSpacing * 0.2))
  );
  ctx.restore();

  // 8. Optional Comic Caption Box for Origin
  if (layout.origin) {
    const ob = layout.origin.box;
    ctx.save();
    if (customization.showEffects) {
      ctx.fillStyle = '#0B0B0B';
      ctx.fillRect(ob.x + 8, ob.y + 8, ob.width, ob.height);
    }
    ctx.fillStyle = customization.accentColor;
    ctx.fillRect(ob.x, ob.y, ob.width, ob.height);
    if (customization.showBorders) {
      ctx.strokeStyle = '#0B0B0B';
      ctx.lineWidth = 4;
      ctx.strokeRect(ob.x, ob.y, ob.width, ob.height);
    }

    ctx.font = `800 15px ${layout.monoFontFamily}`;
    ctx.fillStyle = '#FFE23B';
    ctx.textBaseline = 'top';
    const label = 'MEANWHILE...';
    const lw = ctx.measureText(label).width;
    const lx = getAlignedX(ob.x + 32, ob.width - 64, lw, customization.textAlign);
    ctx.fillText(label, lx, ob.y + 18);

    ctx.font = `700 ${layout.origin.fontSize}px ${layout.bodyFontFamily}`;
    ctx.fillStyle = '#FFFFFF';
    drawMultilineTrackedText(
      ctx,
      layout.origin.lines,
      ob.x + 32,
      ob.y + 48,
      ob.width - 64,
      layout.origin.lineHeightPx,
      customization.textAlign,
      0
    );
    ctx.restore();
  }

  // 8.5. Subtle Curiosity Microcopy
  drawCuriosityMicrocopy(ctx, layout, customization, {
    textColor: hexToRgba('#0B0B0B', 0.86),
    accentColor: customization.accentColor,
    dotPrefix: true,
  });

  // 9. Footer
  drawCreatorFooter(ctx, layout, content, customization, {
    usernameColor: '#0B0B0B',
    websiteColor: '#0B0B0B',
    borderColor: customization.showBorders ? '#0B0B0B' : undefined,
  });
};
