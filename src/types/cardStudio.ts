export type CardTemplateId =
  | 'editorial'
  | 'neon'
  | 'y2k'
  | 'brutalist'
  | 'sticker'
  | 'luxe'
  | 'glitch'
  | 'pop';

export type CardExportFormat = 'portrait' | 'story';

export type CardTextAlign = 'left' | 'center' | 'right';
export type CardFontWeight = '400' | '500' | '700' | '900';
export type CardSpacingDensity = 'compact' | 'normal' | 'airy';
export type CardLogoSize = 'sm' | 'md' | 'lg';
export type CardBrandingPosition = 'top' | 'bottom';
export type CardTitlePosition = 'top' | 'balanced' | 'center';
export type CardMeaningPosition = 'tight' | 'balanced' | 'anchored';
export type CardOriginPosition = 'below-meaning' | 'above-footer';

export type CardFontId =
  | 'archivo-black'
  | 'dm-sans'
  | 'ibm-mono'
  | 'playfair'
  | 'cormorant'
  | 'syne'
  | 'bricolage'
  | 'space-mono'
  | 'fredoka'
  | 'bangers'
  | 'outfit';

export interface CardContentData {
  term: string;
  definition: string;
  origin?: string;
  curiosityLine?: string;
  category: string;
  creatorUsername: string;
  websiteUrl: string;
}

export interface CardGradientPreset {
  id: string;
  label: string;
  angleDeg: number;
  stops: Array<{ offset: number; color: string }>;
}

export interface CardCustomization {
  // Typography
  titleFontId: CardFontId;
  bodyFontId: CardFontId;
  titleSizeScale: number; // 0.75 - 1.35
  bodySizeScale: number; // 0.80 - 1.25
  fontWeight: CardFontWeight;
  textAlign: CardTextAlign;
  letterSpacing: number; // -2 to 8 px at 1080px canvas width
  lineHeight: number; // 1.15 - 1.65

  // Colours
  bgColor: string;
  primaryTextColor: string;
  secondaryTextColor: string;
  accentColor: string;
  useGradient: boolean;
  gradientId: string;

  // Layout
  titlePosition: CardTitlePosition;
  meaningPosition: CardMeaningPosition;
  originPosition: CardOriginPosition;
  spacing: CardSpacingDensity;
  showOrigin: boolean;
  showCategoryBadge: boolean;

  // Decorative elements
  showShapes: boolean;
  showTexture: boolean;
  showBorders: boolean;
  showEffects: boolean;

  // Branding & Engagement
  showLogo: boolean;
  logoSize: CardLogoSize;
  brandingPosition: CardBrandingPosition;
  showWebsite: boolean;
  showCuriosityLine: boolean;
}

export interface CardTemplateMeta {
  id: CardTemplateId;
  number: string;
  name: string;
  tagline: string;
  styleGroup: string;
  swatchColors: [string, string, string];
  defaults: CardCustomization;
}

export interface FormatDimensions {
  id: CardExportFormat;
  label: string;
  ratioLabel: string;
  width: number;
  height: number;
  safeMargins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
}

export interface LayoutBox {
  id: 'brand' | 'category' | 'title' | 'meaning' | 'origin' | 'curiosity' | 'footer';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WrappedTextBlock {
  lines: string[];
  fontSize: number;
  lineHeightPx: number;
  totalHeight: number;
  maxLineWidth: number;
  box: LayoutBox;
}

export interface ComputedCardLayout {
  format: FormatDimensions;
  safeArea: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  hasOrigin: boolean;
  hasCuriosity: boolean;
  brandBox: LayoutBox | null;
  categoryBox: LayoutBox | null;
  title: WrappedTextBlock;
  meaning: WrappedTextBlock;
  origin: WrappedTextBlock | null;
  curiosity: WrappedTextBlock | null;
  footerBox: LayoutBox;
  dividerY: number | null;
  titleFontFamily: string;
  bodyFontFamily: string;
  monoFontFamily: string;
  allBoxes: LayoutBox[];
  scaleFactorApplied: number;
}

export interface CardValidationIssue {
  code:
    | 'EMPTY_TERM'
    | 'EMPTY_DEFINITION'
    | 'OUT_OF_SAFE_AREA'
    | 'BOX_OVERLAP'
    | 'TEXT_CLIPPED'
    | 'FONTS_LOADING'
    | 'LOW_CONTRAST'
    | 'BRANDING_HIDDEN';
  severity: 'error' | 'warning';
  message: string;
}

export interface CardValidationResult {
  valid: boolean;
  errors: CardValidationIssue[];
  warnings: CardValidationIssue[];
}
