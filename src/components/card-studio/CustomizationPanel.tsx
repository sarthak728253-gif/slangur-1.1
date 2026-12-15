import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  LayoutGrid,
  Palette,
  RefreshCw,
  Sparkles,
  Type,
} from 'lucide-react';
import { CARD_FONTS } from '../../lib/cardFonts';
import { CARD_GRADIENT_PRESETS } from '../../lib/cardTemplatesConfig';
import {
  CardBrandingPosition,
  CardCustomization,
  CardFontId,
  CardFontWeight,
  CardLogoSize,
  CardMeaningPosition,
  CardOriginPosition,
  CardSpacingDensity,
  CardTextAlign,
  CardTitlePosition,
} from '../../types/cardStudio';

type ControlTab = 'typography' | 'colors' | 'layout' | 'style';

interface CustomizationPanelProps {
  customization: CardCustomization;
  originText: string;
  onOriginTextChange: (val: string) => void;
  curiosityLine: string;
  onRefreshCuriosityLine: () => void;
  onChange: <K extends keyof CardCustomization>(key: K, value: CardCustomization[K]) => void;
}

const controlInputClass =
  'w-full border-2 border-[#080808]/35 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010] px-2.5 py-2 text-xs font-semibold text-[#080808] dark:text-[#F8F7EF] focus:outline-none focus:border-[#080808] dark:focus:border-[#F1F56A]';

function ToggleRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className={`flex items-center justify-between gap-3 py-2 border-b border-[#080808]/10 dark:border-[#F8F7EF]/10 last:border-b-0 ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-bold text-[#080808] dark:text-[#F8F7EF]">{label}</span>
        {hint && (
          <span className="block text-[11px] text-[#080808]/55 dark:text-[#F8F7EF]/55">
            {hint}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-[#080808] dark:accent-[#F1F56A] cursor-pointer"
      />
    </label>
  );
}

function ColorPickerRow({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <label
        htmlFor={id}
        className="text-xs font-bold text-[#080808] dark:text-[#F8F7EF]"
      >
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#080808'}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-9 border-2 border-[#080808] dark:border-[#F8F7EF]/35 bg-transparent cursor-pointer p-0.5"
        />
        <input
          type="text"
          aria-label={`${label} hex value`}
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v);
          }}
          className="w-[74px] border-2 border-[#080808]/30 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010] px-1.5 py-1 font-mono text-[11px] uppercase text-[#080808] dark:text-[#F8F7EF]"
        />
      </div>
    </div>
  );
}

export function CustomizationPanel({
  customization,
  originText,
  onOriginTextChange,
  curiosityLine,
  onRefreshCuriosityLine,
  onChange,
}: CustomizationPanelProps) {
  const [activeTab, setActiveTab] = useState<ControlTab>('typography');

  const tabs: Array<{ id: ControlTab; label: string; icon: typeof Type }> = [
    { id: 'typography', label: 'Type', icon: Type },
    { id: 'colors', label: 'Colors', icon: Palette },
    { id: 'layout', label: 'Layout', icon: LayoutGrid },
    { id: 'style', label: 'Brand', icon: Sparkles },
  ];

  const segmentedBtn = (active: boolean) =>
    `flex-1 py-1.5 px-2 text-xs font-bold border-2 transition-colors cursor-pointer ${
      active
        ? 'border-[#080808] dark:border-[#F1F56A] bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
        : 'border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A]'
    }`;

  return (
    <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C]">
      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Card customization sections"
        className="grid grid-cols-4 border-b-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#101010]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`studio-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-bold border-r last:border-r-0 border-[#080808]/20 dark:border-[#F8F7EF]/15 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                  : 'text-[#080808]/75 dark:text-[#F8F7EF]/75 hover:bg-[#080808]/8 dark:hover:bg-[#F8F7EF]/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div className="p-4 space-y-4">
        {activeTab === 'typography' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="studio-title-font"
                className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65"
              >
                Title Font Family
              </label>
              <select
                id="studio-title-font"
                value={customization.titleFontId}
                onChange={(e) => onChange('titleFontId', e.target.value as CardFontId)}
                className={controlInputClass}
              >
                {CARD_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({f.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="studio-body-font"
                className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65"
              >
                Body Font Family
              </label>
              <select
                id="studio-body-font"
                value={customization.bodyFontId}
                onChange={(e) => onChange('bodyFontId', e.target.value as CardFontId)}
                className={controlInputClass}
              >
                {CARD_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} ({f.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Title Size Scale */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <label htmlFor="studio-title-scale">Title Size</label>
                <span className="font-mono text-[11px] opacity-70">
                  {Math.round(customization.titleSizeScale * 100)}%
                </span>
              </div>
              <input
                id="studio-title-scale"
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={customization.titleSizeScale}
                onChange={(e) => onChange('titleSizeScale', Number(e.target.value))}
                className="w-full accent-[#080808] dark:accent-[#F1F56A] cursor-pointer"
              />
            </div>

            {/* Body Size Scale */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <label htmlFor="studio-body-scale">Meaning Size</label>
                <span className="font-mono text-[11px] opacity-70">
                  {Math.round(customization.bodySizeScale * 100)}%
                </span>
              </div>
              <input
                id="studio-body-scale"
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={customization.bodySizeScale}
                onChange={(e) => onChange('bodySizeScale', Number(e.target.value))}
                className="w-full accent-[#080808] dark:accent-[#F1F56A] cursor-pointer"
              />
            </div>

            {/* Font Weight */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Font Weight
              </span>
              <div className="flex gap-1.5">
                {(['400', '500', '700', '900'] as CardFontWeight[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChange('fontWeight', w)}
                    className={segmentedBtn(customization.fontWeight === w)}
                  >
                    {w === '400' ? 'Reg' : w === '500' ? 'Med' : w === '700' ? 'Bold' : 'Black'}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Alignment */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Text Alignment
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'left', icon: AlignLeft, label: 'Left' },
                    { id: 'center', icon: AlignCenter, label: 'Center' },
                    { id: 'right', icon: AlignRight, label: 'Right' },
                  ] as Array<{ id: CardTextAlign; icon: typeof AlignLeft; label: string }>
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Align ${item.label}`}
                      onClick={() => onChange('textAlign', item.id)}
                      className={`flex items-center justify-center gap-1 ${segmentedBtn(
                        customization.textAlign === item.id
                      )}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Letter Spacing */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <label htmlFor="studio-letter-spacing">Letter Spacing</label>
                <span className="font-mono text-[11px] opacity-70">
                  {customization.letterSpacing > 0 ? `+${customization.letterSpacing}` : customization.letterSpacing}px
                </span>
              </div>
              <input
                id="studio-letter-spacing"
                type="range"
                min={-2}
                max={8}
                step={0.5}
                value={customization.letterSpacing}
                onChange={(e) => onChange('letterSpacing', Number(e.target.value))}
                className="w-full accent-[#080808] dark:accent-[#F1F56A] cursor-pointer"
              />
            </div>

            {/* Line Height */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <label htmlFor="studio-line-height">Line Height</label>
                <span className="font-mono text-[11px] opacity-70">
                  {customization.lineHeight.toFixed(2)}×
                </span>
              </div>
              <input
                id="studio-line-height"
                type="range"
                min={1.15}
                max={1.65}
                step={0.05}
                value={customization.lineHeight}
                onChange={(e) => onChange('lineHeight', Number(e.target.value))}
                className="w-full accent-[#080808] dark:accent-[#F1F56A] cursor-pointer"
              />
            </div>
          </div>
        )}

        {activeTab === 'colors' && (
          <div className="space-y-4">
            <ToggleRow
              id="studio-use-gradient"
              label="Use Background Gradient"
              hint="Turn off to use your solid custom background color"
              checked={customization.useGradient}
              onChange={(val) => onChange('useGradient', val)}
            />

            {customization.useGradient && (
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                  Gradient Presets
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {CARD_GRADIENT_PRESETS.filter((g) => g.id !== 'none').map((preset) => {
                    const active = customization.gradientId === preset.id;
                    const cssGrad = `linear-gradient(${preset.angleDeg}deg, ${preset.stops
                      .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
                      .join(', ')})`;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onChange('useGradient', true);
                          onChange('gradientId', preset.id);
                        }}
                        className={`flex items-center gap-2 border-2 px-2 py-1.5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A]/25'
                            : 'border-[#080808]/20 dark:border-[#F8F7EF]/20 hover:border-[#080808] dark:hover:border-[#F1F56A]'
                        }`}
                      >
                        <span
                          className="h-5 w-5 shrink-0 border border-[#080808]/35"
                          style={{ background: cssGrad }}
                          aria-hidden="true"
                        />
                        <span className="text-[11px] font-semibold truncate text-[#080808] dark:text-[#F8F7EF]">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
              <ColorPickerRow
                id="studio-bg-color"
                label="Background"
                value={customization.bgColor}
                onChange={(hex) => {
                  onChange('useGradient', false);
                  onChange('bgColor', hex);
                }}
              />
              <ColorPickerRow
                id="studio-primary-text-color"
                label="Primary Text"
                value={customization.primaryTextColor}
                onChange={(hex) => onChange('primaryTextColor', hex)}
              />
              <ColorPickerRow
                id="studio-secondary-text-color"
                label="Secondary Text"
                value={customization.secondaryTextColor}
                onChange={(hex) => onChange('secondaryTextColor', hex)}
              />
              <ColorPickerRow
                id="studio-accent-color"
                label="Accent Color"
                value={customization.accentColor}
                onChange={(hex) => onChange('accentColor', hex)}
              />
            </div>
          </div>
        )}

        {activeTab === 'layout' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Title Position
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'top', label: 'Top' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'center', label: 'Center' },
                  ] as Array<{ id: CardTitlePosition; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange('titlePosition', opt.id)}
                    className={segmentedBtn(customization.titlePosition === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Meaning Placement
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'tight', label: 'Tight' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'anchored', label: 'Spaced' },
                  ] as Array<{ id: CardMeaningPosition; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange('meaningPosition', opt.id)}
                    className={segmentedBtn(customization.meaningPosition === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Origin / Example Position
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'below-meaning', label: 'Under Meaning' },
                    { id: 'above-footer', label: 'Above Footer' },
                  ] as Array<{ id: CardOriginPosition; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange('originPosition', opt.id)}
                    className={segmentedBtn(customization.originPosition === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Spacing Density
              </span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'compact', label: 'Compact' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'airy', label: 'Airy' },
                  ] as Array<{ id: CardSpacingDensity; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange('spacing', opt.id)}
                    className={segmentedBtn(customization.spacing === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
              <ToggleRow
                id="studio-show-category"
                label="Show Category Tag"
                checked={customization.showCategoryBadge}
                onChange={(val) => onChange('showCategoryBadge', val)}
              />
              <ToggleRow
                id="studio-show-origin"
                label="Show Origin / Example"
                hint={
                  originText.trim()
                    ? 'Automatically removed with zero gap when turned off'
                    : 'No origin text yet — add one below if you want'
                }
                checked={customization.showOrigin && originText.trim().length > 0}
                disabled={originText.trim().length === 0}
                onChange={(val) => onChange('showOrigin', val)}
              />
            </div>

            {/* Optional local origin / usage note (never mutates Firestore) */}
            <div className="space-y-1.5">
              <label
                htmlFor="studio-origin-input"
                className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65"
              >
                Optional Origin / Usage Quote (Card Only)
              </label>
              <textarea
                id="studio-origin-input"
                rows={2}
                maxLength={200}
                value={originText}
                onChange={(e) => {
                  onOriginTextChange(e.target.value);
                  if (e.target.value.trim() && !customization.showOrigin) {
                    onChange('showOrigin', true);
                  }
                }}
                placeholder="Leave blank to omit the origin section cleanly..."
                className={controlInputClass}
              />
            </div>
          </div>
        )}

        {activeTab === 'style' && (
          <div className="space-y-4">
            <div>
              <span className="block mb-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Decorative Elements
              </span>
              <ToggleRow
                id="studio-show-shapes"
                label="Decorative Shapes & Accents"
                checked={customization.showShapes}
                onChange={(val) => onChange('showShapes', val)}
              />
              <ToggleRow
                id="studio-show-texture"
                label="Background Texture & Pattern"
                checked={customization.showTexture}
                onChange={(val) => onChange('showTexture', val)}
              />
              <ToggleRow
                id="studio-show-borders"
                label="Borders & Framing"
                checked={customization.showBorders}
                onChange={(val) => onChange('showBorders', val)}
              />
              <ToggleRow
                id="studio-show-effects"
                label="Template Effects (Glow / Glitch / Shadow)"
                checked={customization.showEffects}
                onChange={(val) => onChange('showEffects', val)}
              />
            </div>

            <div className="pt-2 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15 space-y-3">
              <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#080808]/65 dark:text-[#F8F7EF]/65">
                Slangur Branding
              </span>
              <ToggleRow
                id="studio-show-logo"
                label="Show Slangur Logo"
                checked={customization.showLogo}
                onChange={(val) => onChange('showLogo', val)}
              />

              {customization.showLogo && (
                <>
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold">Logo Size</span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'sm', label: 'Small' },
                          { id: 'md', label: 'Medium' },
                          { id: 'lg', label: 'Large' },
                        ] as Array<{ id: CardLogoSize; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChange('logoSize', opt.id)}
                          className={segmentedBtn(customization.logoSize === opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold">Logo Position</span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'top', label: 'Top' },
                          { id: 'bottom', label: 'Bottom' },
                        ] as Array<{ id: CardBrandingPosition; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChange('brandingPosition', opt.id)}
                          className={segmentedBtn(customization.brandingPosition === opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <ToggleRow
                id="studio-show-website"
                label="Show Website Address"
                hint="Displays slangur.app in the card footer"
                checked={customization.showWebsite}
                onChange={(val) => onChange('showWebsite', val)}
              />

              <div className="pt-2 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15 space-y-2">
                <ToggleRow
                  id="studio-show-curiosity"
                  label="Curiosity Line"
                  hint="Subtle prompt encouraging viewers to explore Slangur"
                  checked={customization.showCuriosityLine}
                  onChange={(val) => onChange('showCuriosityLine', val)}
                />

                {customization.showCuriosityLine && (
                  <div className="flex items-center justify-between gap-2 border-2 border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#F8F7EF] dark:bg-[#101010] px-2.5 py-2">
                    <p
                      data-testid="studio-curiosity-preview"
                      className="text-[11px] font-medium italic leading-snug text-[#080808]/85 dark:text-[#F8F7EF]/85 min-w-0"
                    >
                      “{curiosityLine}”
                    </p>
                    <button
                      type="button"
                      onClick={onRefreshCuriosityLine}
                      aria-label="Choose a different curiosity line"
                      data-testid="studio-refresh-curiosity-btn"
                      title="Try another line"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#080808]/30 dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] hover:bg-[#F1F56A] hover:text-[#080808] dark:hover:border-[#F1F56A] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
