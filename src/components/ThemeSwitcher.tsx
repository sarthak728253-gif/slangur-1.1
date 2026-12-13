import { useEffect, useRef, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ThemeMode } from '../types/slang';

const THEME_OPTIONS: { value: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { mode, resolvedTheme, setMode } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const ActiveIcon = mode === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  if (compact) {
    return (
      <div className="flex items-center border border-[#080808] dark:border-[#F8F7EF]/30" role="group" aria-label="Theme preference">
        {THEME_OPTIONS.map(({ value, label, Icon }) => {
          const active = mode === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={active}
              className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                  : 'bg-transparent text-[#080808] hover:bg-[#080808]/10 dark:text-[#F8F7EF] dark:hover:bg-[#252525]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Switch theme (current: ${mode})`}
        className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-transparent text-[#080808] hover:border-[#080808] hover:bg-[#080808]/5 dark:text-[#F8F7EF] dark:hover:border-[#F1F56A] dark:hover:text-[#F1F56A] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]"
      >
        <ActiveIcon className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Theme mode"
          className="absolute right-0 mt-2 w-36 border-2 border-[#080808] bg-[#FFFFFF] dark:border-[#F1F56A] dark:bg-[#1C1C1C] editorial-shadow-sm z-50"
        >
          {THEME_OPTIONS.map(({ value, label, Icon }) => {
            const active = mode === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setMode(value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] hover:bg-[#F8F7EF] dark:text-[#F8F7EF] dark:hover:bg-[#252525]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </span>
                {active && <span className="font-mono text-[10px]">ON</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
