import { useEffect, useRef, useState } from 'react';
import {
  CardContentData,
  CardCustomization,
  CardExportFormat,
  CardTemplateId,
  CardValidationResult,
} from '../../types/cardStudio';
import { ensureCardFontsLoaded } from '../../lib/cardFonts';
import { CARD_FORMATS } from '../../lib/cardTemplatesConfig';
import { renderCardToCanvas } from '../../lib/cardTemplates';

interface CardCanvasPreviewProps {
  content: CardContentData;
  templateId: CardTemplateId;
  formatId: CardExportFormat;
  customization: CardCustomization;
  onValidationChange?: (result: CardValidationResult) => void;
}

/**
 * Renders the exact unified 1080×1350 or 1080×1920 Canvas 2D card live.
 * Because the preview uses the exact same render pipeline as PNG export,
 * what the user sees on screen matches the exported PNG pixel-for-pixel.
 */
export function CardCanvasPreview({
  content,
  templateId,
  formatId,
  customization,
  onValidationChange,
}: CardCanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [isValid, setIsValid] = useState(true);

  const format = CARD_FORMATS[formatId];

  // Ensure selected template/custom Google Fonts are loaded before final crisp draw
  useEffect(() => {
    let cancelled = false;
    setFontsReady(false);
    ensureCardFontsLoaded([
      customization.titleFontId,
      customization.bodyFontId,
      'archivo-black',
      'ibm-mono',
    ]).then((loaded) => {
      if (!cancelled) {
        setFontsReady(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customization.titleFontId, customization.bodyFontId]);

  // Draw on requestAnimationFrame whenever inputs or font readiness change
  useEffect(() => {
    let rafId = 0;
    rafId = window.requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const result = renderCardToCanvas(
        canvas,
        content,
        templateId,
        formatId,
        customization,
        fontsReady
      );
      setIsValid(result.validation.valid);
      onValidationChange?.(result.validation);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [content, templateId, formatId, customization, fontsReady, onValidationChange]);

  const aspectClass = formatId === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]';
  const maxWidthClass =
    formatId === 'story'
      ? 'max-w-[290px] sm:max-w-[330px] xl:max-w-[350px]'
      : 'max-w-[380px] sm:max-w-[440px] xl:max-w-[470px]';

  return (
    <div className="w-full flex items-center justify-center">
      <div
        className={`relative w-full ${maxWidthClass} ${aspectClass} border-2 border-[#080808] dark:border-[#F8F7EF]/35 bg-[#FFFFFF] dark:bg-[#1C1C1C] editorial-shadow overflow-hidden`}
      >
        <canvas
          ref={canvasRef}
          width={format.width}
          height={format.height}
          aria-label={`Live card preview for ${content.term} using ${templateId} template in ${format.label} format`}
          data-testid="card-studio-canvas"
          data-template={templateId}
          data-format={formatId}
          data-width={format.width}
          data-height={format.height}
          data-valid={String(isValid)}
          data-fonts-ready={String(fontsReady)}
          className="block w-full h-full object-contain"
        />
      </div>
    </div>
  );
}
