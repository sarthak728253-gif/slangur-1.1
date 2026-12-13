import { useEffect, useState } from 'react';

interface EditorialImageProps {
  src: string;
  alt: string;
  fallbackLabel?: string;
  className?: string;
  imgClassName?: string;
  accent?: 'pink' | 'blue' | 'mint' | 'acid';
}

const ACCENT_BG: Record<NonNullable<EditorialImageProps['accent']>, string> = {
  pink: 'bg-[#E95B9C]/20 dark:bg-[#E95B9C]/15',
  blue: 'bg-[#8CCBFA]/25 dark:bg-[#8CCBFA]/15',
  mint: 'bg-[#A6DDAA]/25 dark:bg-[#A6DDAA]/15',
  acid: 'bg-[#F1F56A]/45 dark:bg-[#F1F56A]/15',
};

export function EditorialImage({
  src,
  alt,
  fallbackLabel,
  className = '',
  imgClassName = '',
  accent = 'acid',
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden border border-[#080808] dark:border-[#333333] ${ACCENT_BG[accent]} ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="px-6 py-8 text-center">
          <span className="font-display block text-2xl sm:text-3xl tracking-tight text-[#080808] dark:text-[#F8F7EF]">
            {fallbackLabel || 'slangur.'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#1C1C1C]/10 dark:bg-[#252525] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-transform duration-300 ease-out ${imgClassName}`}
      />
    </div>
  );
}
