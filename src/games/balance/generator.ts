import { createRng, Rng } from '../../core/rng';
import { BalanceConfig, BalancePuzzle, Question, Scale } from './types';

function tryGenerate(cfg: BalanceConfig, rng: Rng): BalancePuzzle | null {
  const k = cfg.clues + 1;
  // ratio[i] = weight(i) / weight(i+1)
  const ratios = Array.from({ length: k - 1 }, () => rng.pick(cfg.ratios));
  const weights = Array<number>(k).fill(1);
  for (let i = k - 2; i >= 0; i--) weights[i] = weights[i + 1] * ratios[i];

  // Clue i always links item i and item i+1, so the scales read as a chain.
  // Like the book, some are doubled ("2 ▲ = 2 ♥") and some put the lighter
  // items on the left ("2 🐊 = 1 🐘").
  const clues: Scale[] = ratios.map((r, i) => {
    let a = 1;
    let b = r;
    if (r * 2 <= cfg.maxPerPan && rng.next() < (r === 1 ? 0.45 : 0.2)) {
      a *= 2;
      b *= 2;
    }
    const heavy = { item: i, count: a };
    const light = { item: i + 1, count: b };
    return rng.next() < 0.3 ? { left: light, right: heavy } : { left: heavy, right: light };
  });
  if (clues.some((c) => c.left.count > cfg.maxPerPan || c.right.count > cfg.maxPerPan)) return null;

  const q = (heavy: number, light: number): Question => ({
    heavy,
    light,
    answer: weights[heavy] / weights[light],
    path: Array.from({ length: light - heavy }, (_, j) => heavy + j),
  });
  // one question per scale, then questions that need several scales
  const direct = ratios.map((_, i) => q(i, i + 1));
  const farPairs: [number, number][] = [];
  for (let a = 0; a < k; a++) for (let b = a + 2; b < k; b++) farPairs.push([a, b]);
  const derived = rng
    .shuffle(farPairs)
    .map(([a, b]) => q(a, b))
    .filter((x) => x.answer <= cfg.maxAnswer)
    .slice(0, cfg.derived)
    .sort((x, y) => x.path.length - y.path.length || y.heavy - x.heavy);
  if (derived.length < cfg.derived) return null;
  const questions = [...direct, ...derived];
  if (questions.some((x) => x.answer > cfg.maxAnswer)) return null;

  const key = clues.map((c) => `${c.left.count}x${c.left.item}=${c.right.count}x${c.right.item}`).join(';');
  return { weights, clues, questions, key };
}

export function generateBalance(
  cfg: BalanceConfig,
  opts: { rng?: Rng; avoid?: ReadonlySet<string>; maxTries?: number } = {},
): BalancePuzzle {
  const rng = opts.rng ?? createRng();
  let fallback: BalancePuzzle | null = null;
  for (let i = 0; i < (opts.maxTries ?? 1000); i++) {
    const p = tryGenerate(cfg, rng);
    if (!p) continue;
    if (!opts.avoid?.has(p.key)) return p;
    fallback ??= p;
  }
  if (fallback) return fallback;
  throw new Error(`Could not generate a balance puzzle for ${JSON.stringify(cfg)}`);
}
