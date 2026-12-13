import React from 'react';

export function StarburstSticker({
  label,
  className = '',
  bgColor = '#E95B9C',
  textColor = '#080808',
}: {
  label: string;
  className?: string;
  bgColor?: string;
  textColor?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none sticker-gentle ${className}`}
      style={{ ['--sticker-rot' as string]: '-8deg' } as React.CSSProperties}
    >
      <div className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center">
        <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[2px_2px_0px_#080808]">
          <path
            d="M50 2 L59 18 L77 10 L76 28 L95 31 L84 46 L98 60 L81 67 L87 85 L68 82 L64 99 L50 87 L36 99 L32 82 L13 85 L19 67 L2 60 L16 46 L5 31 L24 28 L23 10 L41 18 Z"
            fill={bgColor}
            stroke="#080808"
            strokeWidth="2.4"
            strokeLinejoin="miter"
          />
        </svg>
        <span
          className="font-display absolute max-w-[60px] sm:max-w-[68px] text-center text-[9px] sm:text-[10px] uppercase leading-[1.08] tracking-tight"
          style={{ color: textColor }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

export function TapeLabelSticker({
  label,
  className = '',
  bgColor = '#8CCBFA',
}: {
  label: string;
  className?: string;
  bgColor?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none border-2 border-[#080808] px-3 py-1.5 font-display text-xs uppercase tracking-wide text-[#080808] shadow-[3px_3px_0px_#080808] ${className}`}
      style={{ backgroundColor: bgColor }}
    >
      {label}
    </div>
  );
}

export function HandUnderline({
  className = '',
  color = '#E95B9C',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 16"
      fill="none"
      className={`w-full h-3.5 ${className}`}
      preserveAspectRatio="none"
    >
      <path
        d="M3 11.5C58 4.5 142 3.2 237 9.8"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="square"
      />
    </svg>
  );
}
