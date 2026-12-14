import { Crown, Sparkles } from 'lucide-react';
import { getRoleConfigForLevel } from '../lib/xpLogic';

interface RoleBadgeProps {
  level: number;
  title: string;
  isCustom?: boolean;
  size?: 'sm' | 'md';
  showLevel?: boolean;
  className?: string;
}

const LEVEL_STYLES: Record<number, string> = {
  1: 'bg-[#F8F7EF] text-[#080808] border-[#080808]/45 dark:bg-[#252525] dark:text-[#F8F7EF] dark:border-[#F8F7EF]/30',
  2: 'bg-[#A6DDAA] text-[#080808] border-[#080808] dark:bg-[#A6DDAA] dark:text-[#080808] dark:border-[#A6DDAA]',
  3: 'bg-[#8CCBFA] text-[#080808] border-[#080808] dark:bg-[#8CCBFA] dark:text-[#080808] dark:border-[#8CCBFA]',
  4: 'bg-[#F1F56A] text-[#080808] border-[#080808] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A]',
  5: 'bg-[#E95B9C] text-[#080808] border-[#080808] dark:bg-[#E95B9C] dark:text-[#080808] dark:border-[#E95B9C]',
  6: 'bg-[#080808] text-[#F1F56A] border-[#080808] dark:bg-[#F8F7EF] dark:text-[#080808] dark:border-[#F8F7EF]',
  7: 'bg-[#080808] text-[#F1F56A] border-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A]',
};

export function RoleBadge({
  level,
  title,
  isCustom = false,
  size = 'sm',
  showLevel = true,
  className = '',
}: RoleBadgeProps) {
  const cfg = getRoleConfigForLevel(level);
  const style = LEVEL_STYLES[cfg.level] ?? LEVEL_STYLES[1];
  const paddedLevel = cfg.level < 10 ? `0${cfg.level}` : String(cfg.level);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border font-semibold leading-none whitespace-nowrap ${
        size === 'md' ? 'px-2.5 py-1.5 text-xs' : 'px-2 py-1 text-[11px]'
      } ${style} ${className}`}
      title={`Level ${cfg.level} · Official role: ${cfg.defaultRole}${isCustom ? ` · Custom title: ${title}` : ''}`}
    >
      {cfg.level === 7 && <Crown className="h-3 w-3 shrink-0" />}
      {isCustom && cfg.level < 7 && <Sparkles className="h-3 w-3 shrink-0" />}
      {showLevel && <span className="font-mono font-bold">LV {paddedLevel}</span>}
      {showLevel && <span aria-hidden="true" className="opacity-45">·</span>}
      <span className="tracking-tight">{title || cfg.defaultRole}</span>
    </span>
  );
}
