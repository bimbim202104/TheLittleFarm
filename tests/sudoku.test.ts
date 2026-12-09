import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { generatePuzzle, randomSolution } from '../src/games/sudoku/generator';
import { countSolutions, forEachSolution, isConsistent, propagate, stepsToSolve } from '../src/games/sudoku/solver';
import { validate } from '../src/games/sudoku/validator';
import { SudokuSession } from '../src/games/sudoku/session';
import { Grid, Puzzle, SudokuConfig, emptyGrid } from '../src/games/sudoku/types';
import { LEVELS as ALL_LEVELS, SudokuLevel } from '../src/data/levels';

const LEVELS = ALL_LEVELS.filter((l): l is SudokuLevel => l.gameId === 'sudoku');

const isLatin = (g: number[][]) => {
  const n = g.length;
  for (let i = 0; i < n; i++) {
    if (new Set(g[i]).size !== n) return false;
    if (new Set(g.map((r) => r[i])).size !== n) return false;
  }
  return g.flat().every((v) => v >= 0 && v < n);
};

/** every completion of the givens agrees with the solution on every target */
const targetsForced = (p: Puzzle) => {
  let ok = true;
  forEachSolution(p.givens, (g) => {
    if (p.targets.some((t) => g[t.r][t.c] !== p.solution[t.r][t.c])) ok = false;
    return ok;
  });
  return ok;
};

describe('solution generator', () => {
  it('produces valid Latin squares of size 2–5', () => {
    const rng = createRng(1);
    for (const n of [2, 3, 4, 5]) for (let i = 0; i < 50; i++) expect(isLatin(randomSolution(n, rng))).toBe(true);
  });

  it('reaches every 2×2 and 3×3 square (2 and 12 of them)', () => {
    const rng = createRng(2);
    for (const [n, total] of [[2, 2], [3, 12]]) {
      const seen = new Set<string>();
      for (let i = 0; i < 2000; i++) seen.add(JSON.stringify(randomSolution(n, rng)));
      expect(seen.size).toBe(total);
    }
  });
});

describe('puzzle generator – every level in data/levels.ts', () => {
  for (const level of LEVELS) {
    it(`${level.id}: valid, solvable by logic, targets forced, difficulty in range`, () => {
      const rng = createRng(42);
      for (let i = 0; i < 200; i++) {
        const p = generatePuzzle(level.sudoku, { rng });
        expect(isLatin(p.solution)).toBe(true);
        // givens agree with the solution
        p.givens.forEach((row, r) => row.forEach((v, c) => v != null && expect(v).toBe(p.solution[r][c])));
        // targets are empty on the board
        for (const t of p.targets) expect(p.givens[t.r][t.c]).toBeNull();
        expect(targetsForced(p)).toBe(true);
        expect(stepsToSolve(p.givens, p.targets)).toBe(p.steps);
        if (level.sudoku.steps) {
          expect(p.steps).toBeGreaterThanOrEqual(level.sudoku.steps[0]);
          expect(p.steps).toBeLessThanOrEqual(level.sudoku.steps[1]);
        }
        if (level.sudoku.mode === 'fill_all') {
          expect(countSolutions(p.givens, 2)).toBe(1);
          const [lo, hi] = level.sudoku.blanks!;
          expect(p.targets.length).toBeGreaterThanOrEqual(lo);
          expect(p.targets.length).toBeLessThanOrEqual(hi);
        } else {
          expect(p.targets).toHaveLength(1);
        }
      }
    });
  }

  it('2×2 puzzles: 3 pictures given, 1 blank, all 8 structures appear', () => {
    const rng = createRng(3);
    const cfg = LEVELS[0].sudoku;
    const keys = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const p = generatePuzzle(cfg, { rng });
      expect(p.givens.flat().filter((v) => v != null)).toHaveLength(3);
      keys.add(p.key);
    }
    expect(keys.size).toBe(8);
  });

  it('avoids recent puzzles when possible', () => {
    const rng = createRng(4);
    const cfg: SudokuConfig = { size: 3, mode: 'single_target', steps: [1, 3] };
    const avoid = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const p = generatePuzzle(cfg, { rng, avoid });
      expect(avoid.has(p.key)).toBe(false);
      avoid.add(p.key);
    }
  });

  it('supports a 4×4 board with only config changes', () => {
    const rng = createRng(5);
    const p = generatePuzzle({ size: 4, mode: 'fill_all', blanks: [6, 8] }, { rng });
    expect(countSolutions(p.givens, 2)).toBe(1);
    expect(p.targets.length).toBeGreaterThanOrEqual(6);
  });
});

describe('solver on the workbook examples', () => {
  // symbols: 0 avocado, 1 orange, 2 watermelon  (book page, puzzle 22)
  it('puzzle 22 needs 2 waves and the "?" is watermelon', () => {
    const g: Grid = [
      [0, null, 2],
      [null, null, null],
      [null, null, 1],
    ];
    const { grid } = propagate(g);
    expect(grid[1][1]).toBe(2);
    expect(stepsToSolve(g, [{ r: 1, c: 1 }])).toBe(2);
  });
  // 0 strawberry, 1 grapes, 2 durian (puzzle 21)
  it('puzzle 21 is a 1-wave puzzle: "?" is strawberry', () => {
    const g: Grid = [
      [0, null, null],
      [null, 1, 0],
      [null, null, 2],
    ];
    expect(stepsToSolve(g, [{ r: 2, c: 1 }])).toBe(1);
    expect(propagate(g).grid[2][1]).toBe(0);
  });
  it('detects inconsistent boards', () => {
    expect(isConsistent([[0, 0], [null, null]])).toBe(false);
    expect(countSolutions([[0, 0], [null, null]])).toBe(0);
  });
});

const fixed2x2: Puzzle = {
  size: 2,
  mode: 'fill_all',
  solution: [
    [0, 1],
    [1, 0],
  ],
  givens: [
    [0, 1],
    [1, null],
  ],
  targets: [{ r: 1, c: 1 }],
  steps: 1,
  key: 'test',
};

describe('validator', () => {
  it('accepts the right answer', () => {
    const e = emptyGrid(2);
    e[1][1] = 0;
    expect(validate(fixed2x2, e)).toMatchObject({ complete: true, correct: true, wrongCells: [] });
  });
  it('reports the wrong cell and the lines where the picture repeats', () => {
    const e = emptyGrid(2);
    e[1][1] = 1;
    const r = validate(fixed2x2, e);
    expect(r.correct).toBe(false);
    expect(r.wrongCells).toEqual([{ r: 1, c: 1 }]);
    expect(r.hintLines).toEqual(
      expect.arrayContaining([
        { kind: 'row', index: 1 },
        { kind: 'col', index: 1 },
      ]),
    );
  });
  it('falls back to the wrong cell row+column when nothing visibly repeats', () => {
    const p: Puzzle = {
      size: 3,
      mode: 'single_target',
      solution: [
        [0, 1, 2],
        [1, 2, 0],
        [2, 0, 1],
      ],
      givens: [
        [0, null, 2],
        [null, null, null],
        [null, null, 1],
      ],
      targets: [{ r: 1, c: 1 }],
      steps: 2,
      key: 'q22',
    };
    const e = emptyGrid(3);
    e[1][1] = 0; // avocado: not visible in row 1 / col 1
    const r = validate(p, e);
    expect(r.wrongCells).toEqual([{ r: 1, c: 1 }]);
    expect(r.hintLines).toEqual([
      { kind: 'row', index: 1 },
      { kind: 'col', index: 1 },
    ]);
  });
  it('finds several wrong cells in a fill_all board', () => {
    const p = generatePuzzle({ size: 3, mode: 'fill_all', blanks: [4, 4] }, { rng: createRng(9) });
    const e = emptyGrid(3);
    p.targets.forEach((t, i) => (e[t.r][t.c] = i < 2 ? (p.solution[t.r][t.c] + 1) % 3 : p.solution[t.r][t.c]));
    const r = validate(p, e);
    expect(r.wrongCells).toHaveLength(2);
    expect(r.hintLines.length).toBeGreaterThan(0);
  });
});

describe('session: 3 attempts', () => {
  it('only allows Check when every target is filled', () => {
    const s = new SudokuSession(fixed2x2);
    expect(s.canCheck()).toBe(false);
    expect(() => s.check()).toThrow();
    expect(s.place({ r: 0, c: 0 }, 1)).toBe(false); // given cell: not editable
    s.place({ r: 1, c: 1 }, 1);
    expect(s.canCheck()).toBe(true);
  });

  it('shake → highlight → failed, keeping the answer between tries', () => {
    const s = new SudokuSession(fixed2x2, 3);
    s.place({ r: 1, c: 1 }, 1);
    expect(s.check().feedback).toBe('shake');
    expect(s.get({ r: 1, c: 1 })).toBe(1); // not cleared
    expect(s.check().feedback).toBe('highlight');
    const last = s.check();
    expect(last.feedback).toBe('failed');
    expect(last.attemptsLeft).toBe(0);
    expect(s.status).toBe('failed');
    expect(s.place({ r: 1, c: 1 }, 0)).toBe(false);
  });

  it('can be solved after mistakes', () => {
    const s = new SudokuSession(fixed2x2, 3);
    s.place({ r: 1, c: 1 }, 1);
    s.check();
    s.place({ r: 1, c: 1 }, 0);
    const o = s.check();
    expect(o.feedback).toBe('solved');
    expect(s.answerSymbols()).toEqual([0]);
  });
});

describe('single_target shows a workbook-like number of pictures', () => {
  for (const level of LEVELS.filter((l) => l.sudoku.givens))
    it(level.id, () => {
      const rng = createRng(11);
      const [lo, hi] = level.sudoku.givens!;
      for (let i = 0; i < 100; i++) {
        const shown = generatePuzzle(level.sudoku, { rng }).givens.flat().filter((v) => v != null).length;
        expect(shown).toBeGreaterThanOrEqual(lo);
        expect(shown).toBeLessThanOrEqual(hi);
      }
    });
});
