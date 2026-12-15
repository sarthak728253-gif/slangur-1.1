import { CardFontId } from '../types/cardStudio';

export interface CardFontSpec {
  id: CardFontId;
  label: string;
  category: 'Display' | 'Editorial Serif' | 'Sans' | 'Playful' | 'Monospace';
  canvasFamily: string;
  googleSpec?: string; // omitted if already loaded in index.html
  fallback: string;
  previewWeight: string;
}

export const CARD_FONTS: CardFontSpec[] = [
  {
    id: 'archivo-black',
    label: 'Archivo Black',
    category: 'Display',
    canvasFamily: '"Archivo Black", sans-serif',
    fallback: 'sans-serif',
    previewWeight: '900',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    category: 'Sans',
    canvasFamily: '"DM Sans", sans-serif',
    fallback: 'sans-serif',
    previewWeight: '700',
  },
  {
    id: 'ibm-mono',
    label: 'IBM Plex Mono',
    category: 'Monospace',
    canvasFamily: '"IBM Plex Mono", monospace',
    fallback: 'monospace',
    previewWeight: '600',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    category: 'Editorial Serif',
    canvasFamily: '"Playfair Display", Georgia, serif',
    googleSpec: 'Playfair+Display:ital,wght@0,500;0,700;0,900;1,500',
    fallback: 'Georgia, serif',
    previewWeight: '700',
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond',
    category: 'Editorial Serif',
    canvasFamily: '"Cormorant Garamond", Georgia, serif',
    googleSpec: 'Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500',
    fallback: 'Georgia, serif',
    previewWeight: '600',
  },
  {
    id: 'syne',
    label: 'Syne',
    category: 'Display',
    canvasFamily: '"Syne", sans-serif',
    googleSpec: 'Syne:wght@600;700;800',
    fallback: 'sans-serif',
    previewWeight: '800',
  },
  {
    id: 'bricolage',
    label: 'Bricolage Grotesque',
    category: 'Display',
    canvasFamily: '"Bricolage Grotesque", sans-serif',
    googleSpec: 'Bricolage+Grotesque:wght@500;700;800',
    fallback: 'sans-serif',
    previewWeight: '800',
  },
  {
    id: 'space-mono',
    label: 'Space Mono',
    category: 'Monospace',
    canvasFamily: '"Space Mono", monospace',
    googleSpec: 'Space+Mono:ital,wght@0,400;0,700;1,400',
    fallback: 'monospace',
    previewWeight: '700',
  },
  {
    id: 'fredoka',
    label: 'Fredoka',
    category: 'Playful',
    canvasFamily: '"Fredoka", sans-serif',
    googleSpec: 'Fredoka:wght@500;600;700',
    fallback: 'sans-serif',
    previewWeight: '700',
  },
  {
    id: 'bangers',
    label: 'Bangers',
    category: 'Playful',
    canvasFamily: '"Bangers", "Archivo Black", Impact, sans-serif',
    googleSpec: 'Bangers',
    fallback: '"Archivo Black", Impact, sans-serif',
    previewWeight: '400',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    category: 'Sans',
    canvasFamily: '"Outfit", sans-serif',
    googleSpec: 'Outfit:wght@400;500;700;800',
    fallback: 'sans-serif',
    previewWeight: '700',
  },
];

const FONT_MAP: Record<CardFontId, CardFontSpec> = Object.fromEntries(
  CARD_FONTS.map((f) => [f.id, f])
) as Record<CardFontId, CardFontSpec>;

const injectedFontLinks = new Set<string>();

export function getCardFontSpec(fontId: CardFontId): CardFontSpec {
  return FONT_MAP[fontId] ?? FONT_MAP['archivo-black'];
}

/**
 * Lazily injects a Google Fonts stylesheet for any template/custom font not already
 * present in index.html, and waits for document.fonts to load with a safe timeout.
 */
export async function ensureCardFontsLoaded(
  fontIds: CardFontId[],
  timeoutMs = 2800
): Promise<boolean> {
  if (typeof document === 'undefined') {
    return true;
  }

  const uniqueIds = Array.from(new Set(fontIds));

  // Inject Google Font stylesheets on demand
  for (const id of uniqueIds) {
    const spec = getCardFontSpec(id);
    if (!spec.googleSpec) continue;
    if (injectedFontLinks.has(spec.id)) continue;

    const existing = document.querySelector(`link[data-card-font="${spec.id}"]`);
    if (!existing) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${spec.googleSpec}&display=swap`;
      link.setAttribute('data-card-font', spec.id);
      document.head.appendChild(link);
    }
    injectedFontLinks.add(spec.id);
  }

  if (!document.fonts) {
    return true;
  }

  const loadPromises = uniqueIds.map((id) => {
    const spec = getCardFontSpec(id);
    const primaryName = spec.canvasFamily.split(',')[0].trim();
    return Promise.all([
      document.fonts.load(`${spec.previewWeight} 48px ${primaryName}`).catch(() => []),
      document.fonts.load(`400 28px ${primaryName}`).catch(() => []),
    ]);
  });

  const timeoutPromise = new Promise<'timeout'>((resolve) => {
    window.setTimeout(() => resolve('timeout'), timeoutMs);
  });

  try {
    const result = await Promise.race([
      Promise.all([...loadPromises, document.fonts.ready]).then(() => 'loaded' as const),
      timeoutPromise,
    ]);
    return result === 'loaded';
  } catch {
    return false;
  }
}
