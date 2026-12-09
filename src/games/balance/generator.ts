import { createRng, Rng } from '../../core/rng';
import { BalanceConfig, BalancePuzzle, Scale } from './types';

const randIn = (rng: Rng, [lo, hi]: [number, number]) => lo + rng.int(hi - lo + 1);

function tryGenerate(cfg: BalanceConfig, rng: Rng): BalancePuzzle | null {
  const k = randIn(rng, cfg.items);
  if (k < 2) return null;
  // ratio[i] = weight(i) / weight(i+1)
  const ratios = Array.from({ length: k - 1 }, () => rng.pick(cfg.ratios));
  const weights = Array<number>(k).fill(1);
  for (let i = k - 2; i >= 0; i--) weights[i] = weights[i + 1] * ratios[i];

  // one clue per neighbouring pair, sometimes doubled ("2 ▲ = 2 ♥"), sometimes mirrored
  const clues: { scale: Scale; pair: number }[] = ratios.map((r, i) => {
    let a = 1;
    let b = r;
    if (r * 2 <= cfg.maxPerPan && rng.next() < (r === 1 ? 0.5 : 0.25)) {
      a *= 2;
      b *= 2;
    }
    const heavy = { item: i, count: a };
    const light = { item: i + 1, count: b };
    return { scale: rng.next() < 0.3 ? { left: light, right: heavy } : { left: heavy, right: light }, pair: i };
  });
  if (clues.some((c) => c.scale.left.count > cfg.maxPerPan || c.scale.right.count > cfg.maxPerPan)) return null;

  const dist = randIn(rng, cfg.distance);
  if (dist > k - 1) return null;
  const from = rng.int(k - dist);
  const to = from + dist;
  const answer = weights[from] / weights[to];
  if (answer > cfg.maxAnswer || answer < (cfg.minAnswer ?? 1)) return null;

  if (cfg.shuffleClues) rng.shuffle(clues);
  const path = clues.map((c, idx) => (c.pair >= from && c.pair < to ? idx : -1)).filter((i) => i >= 0);
  const key =
    clues.map((c) => `${c.scale.left.count}x${c.scale.left.item}=${c.scale.right.count}x${c.scale.right.item}`).join(';') +
    `|${from}>${to}`;
  return { weights, clues: clues.map((c) => c.scale), question: { left: { item: from, count: 1 }, ask: to }, answer, path, key };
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

/** Total weight of a pan. */
export const panWeight = (weights: number[], item: number, count: number) => weights[item] * count;
