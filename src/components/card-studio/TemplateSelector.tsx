import { Check } from 'lucide-react';
import { CARD_TEMPLATES } from '../../lib/cardTemplatesConfig';
import { CardTemplateId } from '../../types/cardStudio';

interface TemplateSelectorProps {
  selectedId: CardTemplateId;
  onSelect: (templateId: CardTemplateId) => void;
  orientation: 'vertical' | 'horizontal';
}

export function TemplateSelector({
  selectedId,
  onSelect,
  orientation,
}: TemplateSelectorProps) {
  if (orientation === 'horizontal') {
    return (
      <div
        role="radiogroup"
        aria-label="Choose card template"
        className="flex items-stretch gap-2.5 overflow-x-auto pb-2 -mx-1 px-1 snap-x"
      >
        {CARD_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`template-option-${tpl.id}`}
              onClick={() => onSelect(tpl.id)}
              className={`snap-start shrink-0 w-[132px] border-2 text-left p-2.5 transition-all cursor-pointer ${
                active
                  ? 'border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A] text-[#080808] editorial-shadow-sm'
                  : 'border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] font-bold opacity-70">{tpl.number}</span>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {tpl.swatchColors.map((hex, i) => (
                    <span
                      key={`${tpl.id}-sw-${i}`}
                      className="h-3 w-3 border border-[#080808]/40"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <p className="mt-2 font-display text-xs tracking-tight truncate">
                {tpl.name.replace(/^The /, '')}
              </p>
              <p className="mt-0.5 text-[10px] leading-tight opacity-70 truncate">
                {tpl.styleGroup}
              </p>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Choose card template"
      className="space-y-2"
    >
      {CARD_TEMPLATES.map((tpl) => {
        const active = tpl.id === selectedId;
        return (
          <button
            key={tpl.id}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={`template-option-${tpl.id}`}
            onClick={() => onSelect(tpl.id)}
            className={`w-full flex items-center gap-3 border-2 p-2.5 text-left transition-all cursor-pointer ${
              active
                ? 'border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A] text-[#080808] editorial-shadow-sm'
                : 'border-[#080808]/20 dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A]'
            }`}
          >
            {/* Mini tri-color graphic swatch */}
            <div
              className="h-11 w-9 shrink-0 border border-[#080808]/40 flex flex-col overflow-hidden"
              aria-hidden="true"
              style={{ backgroundColor: tpl.swatchColors[0] }}
            >
              <div className="flex-1 flex flex-col justify-center px-1.5 gap-1">
                <span
                  className="block h-1.5 w-full"
                  style={{ backgroundColor: tpl.swatchColors[1] }}
                />
                <span
                  className="block h-1 w-2/3"
                  style={{ backgroundColor: tpl.swatchColors[2] }}
                />
              </div>
              <span
                className="block h-1.5 w-full"
                style={{ backgroundColor: tpl.swatchColors[2] }}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm tracking-tight truncate">
                  {tpl.number}. {tpl.name}
                </span>
                {active && <Check className="h-4 w-4 shrink-0" strokeWidth={2.8} />}
              </div>
              <p
                className={`mt-0.5 text-[11px] leading-snug line-clamp-1 ${
                  active ? 'text-[#080808]/80' : 'text-[#080808]/60 dark:text-[#F8F7EF]/60'
                }`}
              >
                {tpl.tagline}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
