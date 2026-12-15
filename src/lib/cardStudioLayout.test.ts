import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CARD_CURIOSITY_LINES, pickRandomCuriosityLine } from './cardCuriosityLines';
import {
  computeCardLayout,
  fallbackMeasureText,
  validateCardLayout,
  wrapMeasuredText,
} from './cardStudioLayout';
import {
  CARD_FORMATS,
  CARD_TEMPLATES,
  getTemplateDefaults,
  switchTemplatePreservingCompatible,
} from './cardTemplatesConfig';
import { CardContentData, CardExportFormat } from '../types/cardStudio';

const SAMPLE_STANDARD: CardContentData = {
  term: 'Lore',
  definition:
    'The deep, chaotic, and surprisingly dramatic backstory of a friend, niche internet rivalry, or completely ordinary neighborhood coffee shop.',
  origin: 'Wait, you used to play competitive chess in high school? Drop the lore immediately.',
  curiosityLine: 'Know a better slang? Add yours.',
  category: 'Internet Culture',
  creatorUsername: 'maya.wav',
  websiteUrl: 'slangur.app',
};

const EDGE_CASES: Array<{ name: string; content: CardContentData }> = [
  {
    name: 'very short title',
    content: {
      term: 'Bet',
      definition: 'Confirmed. Say less. I am completely in.',
      origin: 'Dinner at 9? Bet.',
      category: 'Everyday Life',
      creatorUsername: 'jay',
      websiteUrl: 'slangur.app',
    },
  },
  {
    name: 'extremely long title (42 chars)',
    content: {
      term: 'Chronically Online Main Character Energy',
      definition:
        'Acting like every minor inconvenience in a coffee shop line is the dramatic season finale of a prestige television drama watched by millions.',
      origin: 'She stared out the bus window in the rain for 40 minutes straight.',
      category: 'Pop Culture',
      creatorUsername: 'velvet_lexicon_official',
      websiteUrl: 'slangur.app',
    },
  },
  {
    name: 'very long description (300 chars)',
    content: {
      term: 'Delulu',
      definition:
        'Playfully or earnestly holding onto gloriously unrealistic optimism about a crush, career leap, or last-minute deadline — often treated as a weirdly effective manifestation strategy when paired with actual hustle and zero fear of looking slightly unhinged in the group chat.',
      origin: 'Staying delulu is literally the only reason I applied for that dream fellowship and got in.',
      category: 'Internet Culture',
      creatorUsername: 'kairo.exe',
      websiteUrl: 'slangur.app',
    },
  },
  {
    name: 'missing origin / example',
    content: {
      term: 'Cooked',
      definition: 'Completely finished, defeated, or out of options with zero chance of recovery.',
      origin: '',
      category: 'Gaming',
      creatorUsername: 'noah',
      websiteUrl: 'slangur.app',
    },
  },
  {
    name: 'long username & emoji unicode',
    content: {
      term: 'Ate & Left No Crumbs ✨🔥',
      definition:
        'Delivered a performance, outfit, or comeback so effortlessly iconic 💀💅 that absolutely zero criticism could possibly survive.',
      origin: 'That final verse literally cleared the entire room 😭🔥',
      category: 'Memes',
      creatorUsername: 'super_ultra_mega_slang_archivist_99',
      websiteUrl: 'slangur.app',
    },
  },
  {
    name: 'single unbroken ultra-long word',
    content: {
      term: 'Supercalifragilisticexpialidociousness',
      definition: 'A hilariously unbroken token test to guarantee zero horizontal clipping.',
      category: 'Memes',
      creatorUsername: 'tester',
      websiteUrl: 'slangur.app',
    },
  },
];

describe('Slangur Card Studio Layout & Validation Engine', () => {
  it('validates all 16 template × format combinations with standard content', () => {
    const formats: CardExportFormat[] = ['portrait', 'story'];
    let passed = 0;

    for (const template of CARD_TEMPLATES) {
      for (const formatId of formats) {
        const defaults = getTemplateDefaults(template.id);
        const layout = computeCardLayout(
          SAMPLE_STANDARD,
          template.id,
          formatId,
          defaults,
          fallbackMeasureText
        );
        const validation = validateCardLayout(layout, SAMPLE_STANDARD, defaults, true);

        assert.equal(
          validation.valid,
          true,
          `Expected ${template.id} (${formatId}) to be valid, got errors: ${validation.errors
            .map((e) => e.message)
            .join('; ')}`
        );
        assert.equal(layout.format.width, CARD_FORMATS[formatId].width);
        assert.equal(layout.format.height, CARD_FORMATS[formatId].height);
        assert.equal(layout.hasOrigin, true);
        assert.ok(layout.origin !== null);
        passed++;
      }
    }

    assert.equal(passed, 16);
  });

  it('validates every edge case across all 8 templates and both formats without overflow or overlap', () => {
    const formats: CardExportFormat[] = ['portrait', 'story'];

    for (const edge of EDGE_CASES) {
      for (const template of CARD_TEMPLATES) {
        for (const formatId of formats) {
          const defaults = getTemplateDefaults(template.id);
          const layout = computeCardLayout(
            edge.content,
            template.id,
            formatId,
            defaults,
            fallbackMeasureText
          );
          const validation = validateCardLayout(layout, edge.content, defaults, true);

          assert.equal(
            validation.valid,
            true,
            `Edge case "${edge.name}" failed on ${template.id}/${formatId}: ${validation.errors
              .map((e) => e.message)
              .join('; ')}`
          );

          // Confirm zero content truncation: every word in definition appears in wrapped lines
          const joinedDef = layout.meaning.lines.join(' ');
          for (const word of edge.content.definition.trim().split(/\s+/)) {
            assert.ok(
              joinedDef.includes(word) || joinedDef.replace(/\s+/g, '').includes(word),
              `Missing word "${word}" in wrapped definition for ${edge.name}`
            );
          }
        }
      }
    }
  });

  it('completely omits origin section when origin is absent and leaves no empty origin box', () => {
    const noOriginContent: CardContentData = {
      ...SAMPLE_STANDARD,
      origin: undefined,
    };
    const defaults = getTemplateDefaults('editorial');
    const layout = computeCardLayout(
      noOriginContent,
      'editorial',
      'portrait',
      defaults,
      fallbackMeasureText
    );
    assert.equal(layout.hasOrigin, false);
    assert.equal(layout.origin, null);
    assert.equal(
      layout.allBoxes.some((b) => b.id === 'origin'),
      false
    );
  });

  it('handles maximum custom font scales and bottom branding without box overlap', () => {
    for (const template of CARD_TEMPLATES) {
      const stressed = {
        ...getTemplateDefaults(template.id),
        titleSizeScale: 1.35,
        bodySizeScale: 1.25,
        lineHeight: 1.6,
        spacing: 'airy' as const,
        brandingPosition: 'bottom' as const,
        logoSize: 'lg' as const,
        originPosition: 'above-footer' as const,
      };
      const layout = computeCardLayout(
        EDGE_CASES[2].content, // 300-char definition
        template.id,
        'portrait',
        stressed,
        fallbackMeasureText
      );
      const validation = validateCardLayout(layout, EDGE_CASES[2].content, stressed, true);
      assert.equal(
        validation.valid,
        true,
        `Stressed customization failed on ${template.id}: ${validation.errors
          .map((e) => e.message)
          .join('; ')}`
      );
    }
  });

  it('preserves compatible user customizations when switching templates while adopting new visual theme', () => {
    const editorialDefaults = getTemplateDefaults('editorial');
    const customized = {
      ...editorialDefaults,
      textAlign: 'right' as const,
      spacing: 'compact' as const,
      brandingPosition: 'bottom' as const,
      showWebsite: false,
      bgColor: '#123456',
    };

    const switched = switchTemplatePreservingCompatible(
      customized,
      'editorial',
      'neon',
      new Set(['textAlign', 'spacing', 'brandingPosition', 'showWebsite', 'bgColor'])
    );

    const neonDefaults = getTemplateDefaults('neon');
    // Compatible layout/branding preferences preserved
    assert.equal(switched.textAlign, 'right');
    assert.equal(switched.spacing, 'compact');
    assert.equal(switched.brandingPosition, 'bottom');
    assert.equal(switched.showWebsite, false);
    // New template's visual theme adopted cleanly
    assert.equal(switched.bgColor, neonDefaults.bgColor);
    assert.equal(switched.accentColor, neonDefaults.accentColor);
    assert.equal(switched.titleFontId, neonDefaults.titleFontId);
  });

  it('rejects empty term or empty definition in pre-export validation', () => {
    const emptyContent: CardContentData = {
      term: '   ',
      definition: '',
      category: 'Memes',
      creatorUsername: 'maya',
      websiteUrl: 'slangur.app',
    };
    const defaults = getTemplateDefaults('brutalist');
    const layout = computeCardLayout(
      emptyContent,
      'brutalist',
      'portrait',
      defaults,
      fallbackMeasureText
    );
    const validation = validateCardLayout(layout, emptyContent, defaults, true);
    assert.equal(validation.valid, false);
    assert.ok(validation.errors.some((e) => e.code === 'EMPTY_TERM'));
    assert.ok(validation.errors.some((e) => e.code === 'EMPTY_DEFINITION'));
  });

  it('wraps long single words safely without exceeding maxWidth', () => {
    const wrapped = wrapMeasuredText(
      'Supercalifragilisticexpialidociousness',
      420,
      72,
      '"Archivo Black", sans-serif',
      '900',
      0,
      fallbackMeasureText
    );
    assert.ok(wrapped.lines.length >= 2);
    assert.ok(wrapped.maxLineWidth <= 425);
    assert.equal(wrapped.lines.join(''), 'Supercalifragilisticexpialidociousness');
  });

  it('selects random curiosity lines without repeating consecutively and validates placement across all 16 combinations', () => {
    assert.ok(CARD_CURIOSITY_LINES.length >= 12);
    let prev = pickRandomCuriosityLine();
    for (let i = 0; i < 100; i++) {
      const next = pickRandomCuriosityLine(prev);
      assert.notEqual(next, prev, 'Curiosity line must not repeat consecutively');
      assert.ok(CARD_CURIOSITY_LINES.includes(next));
      prev = next;
    }

    // Verify all 16 template x format combinations pass with curiosity line enabled + long titles
    const longContentWithCuriosity: CardContentData = {
      ...EDGE_CASES[1].content,
      curiosityLine: "One word. A thousand meanings. What's yours?",
    };

    for (const template of CARD_TEMPLATES) {
      for (const formatId of ['portrait', 'story'] as CardExportFormat[]) {
        const defaults = getTemplateDefaults(template.id);
        assert.equal(defaults.showCuriosityLine, true);
        const layout = computeCardLayout(
          longContentWithCuriosity,
          template.id,
          formatId,
          defaults,
          fallbackMeasureText
        );
        const validation = validateCardLayout(layout, longContentWithCuriosity, defaults, true);
        assert.equal(
          validation.valid,
          true,
          `Curiosity line caused layout error on ${template.id}/${formatId}: ${validation.errors
            .map((e) => e.message)
            .join('; ')}`
        );
        assert.equal(layout.hasCuriosity, true);
        assert.ok(layout.curiosity !== null);
      }
    }

    // Verify disabling showCuriosityLine omits the curiosity box completely
    const hiddenDefaults = { ...getTemplateDefaults('editorial'), showCuriosityLine: false };
    const hiddenLayout = computeCardLayout(
      longContentWithCuriosity,
      'editorial',
      'portrait',
      hiddenDefaults,
      fallbackMeasureText
    );
    assert.equal(hiddenLayout.hasCuriosity, false);
    assert.equal(hiddenLayout.curiosity, null);
    assert.equal(
      hiddenLayout.allBoxes.some((b) => b.id === 'curiosity'),
      false
    );
  });
});
