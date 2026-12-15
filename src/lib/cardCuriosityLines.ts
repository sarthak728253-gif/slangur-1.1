export const CARD_CURIOSITY_LINES: readonly string[] = [
  'Know a better slang? Add yours.',
  'Got your own slang? Drop it on Slangur.',
  'Think we missed one? Tell us.',
  'Your vocabulary deserves a spotlight.',
  "What's your group's secret slang?",
  'Heard something new? Share it with us.',
  'Internet culture starts with people like you.',
  "One word. A thousand meanings. What's yours?",
  'Think you know more? Prove it.',
  'Discover more. Create your own.',
  'Your slang could be the next big thing.',
  'Keep the internet language alive.',
] as const;

let lastSessionCuriosityLine: string | null = null;

/**
 * Selects a random curiosity microcopy line, strictly avoiding immediate
 * repetition against both an explicit `excludeLine` and the last line
 * chosen in the current editing session.
 */
export function pickRandomCuriosityLine(
  excludeLine?: string | null,
  randomFn: () => number = Math.random
): string {
  const blocked = new Set<string>();
  if (excludeLine) blocked.add(excludeLine);
  else if (lastSessionCuriosityLine) blocked.add(lastSessionCuriosityLine);

  const candidates = CARD_CURIOSITY_LINES.filter((line) => !blocked.has(line));
  const pool = candidates.length > 0 ? candidates : CARD_CURIOSITY_LINES;

  const raw = randomFn();
  const clamped = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const index = Math.floor(clamped * pool.length);
  const chosen = pool[index] ?? CARD_CURIOSITY_LINES[0];

  lastSessionCuriosityLine = chosen;
  return chosen;
}
