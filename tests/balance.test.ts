import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { generateBalance } from '../src/games/balance/generator';
import { BalanceSession } from '../src/games/balance/session';
import { BalancePuzzle } from '../src/games/balance/types';
import { Attempts } from '../src/games/shared/attempts';
import { BalanceLevel, LEVELS } from '../src/data/levels';

const balanceLevels = LEVELS.filter((l): l is BalanceLevel => l.gameId === 'balance');

/** Solve only from the clues (no access to weights), the way a child would. */
function solveFromClues(p: BalancePuzzle): number | null {
  // relative weights by propagation from the asked item
  const w = new Map<number, number>([[p.question.ask, 1]]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const c of p.clues) {
      const { left, right } = c;
      if (w.has(left.item) && !w.has(right.item)) {
        w.set(right.item, (w.get(left.item)! * left.count) / right.count);
        changed = true;
      } else if (w.has(right.item) && !w.has(left.item)) {
        w.set(left.item, (w.get(right.item)! * right.count) / left.count);
        changed = true;
      }
    }
  }
  const v = w.get(p.question.left.item);
  return v == null ? null : v * p.question.left.count;
}

describe('balance generator', () => {
  it('has balance levels in data/levels.ts', () => expect(balanceLevels.length).toBeGreaterThan(0));

  for (const level of balanceLevels)
    it(`${level.id}: every clue balances, the answer follows from the clues, limits respected`, () => {
      const cfg = level.balance;
      const rng = createRng(7);
      for (let i = 0; i < 300; i++) {
        const p = generateBalance(cfg, { rng });
        for (const c of p.clues) {
          expect(p.weights[c.left.item] * c.left.count).toBe(p.weights[c.right.item] * c.right.count);
          expect(c.left.count).toBeLessThanOrEqual(cfg.maxPerPan);
          expect(c.right.count).toBeLessThanOrEqual(cfg.maxPerPan);
        }
        expect(Number.isInteger(p.answer)).toBe(true);
        expect(p.answer).toBeGreaterThanOrEqual(cfg.minAnswer ?? 1);
        expect(p.answer).toBeLessThanOrEqual(cfg.maxAnswer);
        expect(solveFromClues(p)).toBe(p.answer);
        const dist = p.question.ask - p.question.left.item;
        expect(dist).toBeGreaterThanOrEqual(cfg.distance[0]);
        expect(dist).toBeLessThanOrEqual(cfg.distance[1]);
        expect(p.path).toHaveLength(dist);
        // the hint path alone is enough
        expect(solveFromClues({ ...p, clues: p.path.map((i) => p.clues[i]) })).toBe(p.answer);
      }
    });

  it('produces many different questions', () => {
    const cfg = balanceLevels[0].balance;
    const rng = createRng(8);
    const keys = new Set<string>();
    for (let i = 0; i < 300; i++) keys.add(generateBalance(cfg, { rng }).key);
    expect(keys.size).toBeGreaterThan(20);
  });
});

describe('balance session', () => {
  const p: BalancePuzzle = {
    weights: [4, 2, 1],
    clues: [
      { left: { item: 0, count: 1 }, right: { item: 1, count: 2 } },
      { left: { item: 1, count: 1 }, right: { item: 2, count: 2 } },
    ],
    question: { left: { item: 0, count: 1 }, ask: 2 },
    answer: 4,
    path: [0, 1],
    key: 't',
  };

  it('needs an item before Check, then tips the right way', () => {
    const s = new BalanceSession(p);
    expect(s.canCheck()).toBe(false);
    s.change(1);
    s.change(1);
    expect(s.tilt()).toBe(-1); // too few: left side goes down
    for (let i = 0; i < 3; i++) s.change(1);
    expect(s.tilt()).toBe(1); // 5 > 4: right side goes down
    s.change(-1);
    expect(s.check()).toMatchObject({ feedback: 'solved', tilt: 0 });
  });

  it('follows the shared 3-try rule', () => {
    const s = new BalanceSession(p);
    s.change(1);
    expect(s.check().feedback).toBe('shake');
    expect(s.count).toBe(1); // answer kept
    expect(s.check().feedback).toBe('highlight');
    expect(s.check().feedback).toBe('failed');
    expect(s.change(1)).toBe(false);
  });

  it('Attempts helper', () => {
    const a = new Attempts(2);
    expect(a.register(false)).toBe('shake');
    expect(a.register(false)).toBe('failed');
  });
});

describe('balance levels with real pictures', () => {
  it('never claim two different items weigh the same', () => {
    for (const level of balanceLevels) {
      const rng = createRng(12);
      for (let i = 0; i < 200; i++) {
        const p = generateBalance(level.balance, { rng });
        for (let j = 1; j < p.weights.length; j++) expect(p.weights[j - 1]).toBeGreaterThan(p.weights[j]);
      }
    }
  });
});
