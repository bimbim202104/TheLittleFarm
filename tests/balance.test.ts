import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { generateBalance } from '../src/games/balance/generator';
import { BalanceSession } from '../src/games/balance/session';
import { BalancePuzzle, Scale } from '../src/games/balance/types';
import { Attempts } from '../src/games/shared/attempts';
import { BalanceLevel, LEVELS } from '../src/data/levels';

const balanceLevels = LEVELS.filter((l): l is BalanceLevel => l.gameId === 'balance');

/** Solve "1 heavy = ? light" using only the given clue scales, the way a child would. */
function solveFromClues(clues: Scale[], heavy: number, light: number): number | null {
  const w = new Map<number, number>([[light, 1]]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const { left, right } of clues) {
      if (w.has(left.item) && !w.has(right.item)) {
        w.set(right.item, (w.get(left.item)! * left.count) / right.count);
        changed = true;
      } else if (w.has(right.item) && !w.has(left.item)) {
        w.set(left.item, (w.get(right.item)! * right.count) / left.count);
        changed = true;
      }
    }
  }
  return w.get(heavy) ?? null;
}

describe('balance generator (workbook layout)', () => {
  it('has balance levels in data/levels.ts', () => expect(balanceLevels.length).toBeGreaterThan(0));

  for (const level of balanceLevels)
    it(`${level.id}: chained clues that balance, direct + joined questions, answers follow from the clues`, () => {
      const cfg = level.balance;
      const rng = createRng(7);
      for (let i = 0; i < 300; i++) {
        const p = generateBalance(cfg, { rng });
        expect(p.clues).toHaveLength(cfg.clues);
        p.clues.forEach((c, j) => {
          // every clue is balanced
          expect(p.weights[c.left.item] * c.left.count).toBe(p.weights[c.right.item] * c.right.count);
          // clue j links item j and item j+1 (a chain, like the book)
          expect([c.left.item, c.right.item].sort()).toEqual([j, j + 1]);
          expect(Math.max(c.left.count, c.right.count)).toBeLessThanOrEqual(cfg.maxPerPan);
        });
        // weights never increase along the chain
        for (let j = 1; j < p.weights.length; j++) expect(p.weights[j]).toBeLessThanOrEqual(p.weights[j - 1]);

        expect(p.questions).toHaveLength(cfg.clues + cfg.derived);
        p.questions.forEach((q, j) => {
          expect(Number.isInteger(q.answer)).toBe(true);
          expect(q.answer).toBeGreaterThanOrEqual(1);
          expect(q.answer).toBeLessThanOrEqual(cfg.maxAnswer);
          expect(solveFromClues(p.clues, q.heavy, q.light)).toBe(q.answer);
          // the hinted scales alone are enough
          expect(solveFromClues(q.path.map((k) => p.clues[k]), q.heavy, q.light)).toBe(q.answer);
          if (j < cfg.clues) expect(q).toMatchObject({ heavy: j, light: j + 1 }); // one per scale, in order
          else expect(q.path.length).toBeGreaterThanOrEqual(2); // needs joining scales
        });
      }
    });

  it('produces many different pages', () => {
    const rng = createRng(8);
    const keys = new Set<string>();
    for (let i = 0; i < 300; i++) keys.add(generateBalance(balanceLevels[1].balance, { rng }).key);
    expect(keys.size).toBeGreaterThan(40);
  });

  it('includes equal weights (1:1) like the book', () => {
    const rng = createRng(9);
    let ones = 0;
    for (let i = 0; i < 200; i++) ones += generateBalance(balanceLevels[1].balance, { rng }).questions.filter((q) => q.answer === 1).length;
    expect(ones).toBeGreaterThan(0);
  });
});

describe('book example (Câu 5): tiger = buffalo, buffalo = 2 elephants, 2 crocodiles = elephant', () => {
  // 0 tiger, 1 buffalo, 2 elephant, 3 crocodile
  const clues: Scale[] = [
    { left: { item: 0, count: 1 }, right: { item: 1, count: 1 } },
    { left: { item: 1, count: 1 }, right: { item: 2, count: 2 } },
    { left: { item: 3, count: 2 }, right: { item: 2, count: 1 } },
  ];
  it('gives the book answers 1, 2, 2, 4, 4', () => {
    expect([
      solveFromClues(clues, 0, 1),
      solveFromClues(clues, 1, 2),
      solveFromClues(clues, 2, 3),
      solveFromClues(clues, 1, 3),
      solveFromClues(clues, 0, 3),
    ]).toEqual([1, 2, 2, 4, 4]);
  });
});

describe('balance session', () => {
  const p: BalancePuzzle = {
    weights: [4, 2, 1],
    clues: [
      { left: { item: 0, count: 1 }, right: { item: 1, count: 2 } },
      { left: { item: 1, count: 1 }, right: { item: 2, count: 2 } },
    ],
    questions: [
      { heavy: 0, light: 1, answer: 2, path: [0] },
      { heavy: 1, light: 2, answer: 2, path: [1] },
      { heavy: 0, light: 2, answer: 4, path: [0, 1] },
    ],
    key: 't',
  };

  it('needs every blank before Check, then reports wrong questions and their scales', () => {
    const s = new BalanceSession(p);
    s.set(0, 2);
    s.set(1, 2);
    expect(s.canCheck()).toBe(false);
    s.set(2, 3);
    const o = s.check();
    expect(o).toMatchObject({ feedback: 'shake', wrong: [2], hintClues: [0, 1] });
    expect(s.answers[2]).toBe(3); // kept so the child can fix it
    s.set(2, 4);
    expect(s.check().feedback).toBe('solved');
  });

  it('follows the shared 3-try rule', () => {
    const s = new BalanceSession(p);
    [1, 1, 1].forEach((v, i) => s.set(i, v));
    expect(s.check().feedback).toBe('shake');
    expect(s.check().feedback).toBe('highlight');
    expect(s.check().feedback).toBe('failed');
    expect(s.set(0, 2)).toBe(false);
  });

  it('Attempts helper', () => {
    const a = new Attempts(2);
    expect(a.register(false)).toBe('shake');
    expect(a.register(false)).toBe('failed');
  });
});
