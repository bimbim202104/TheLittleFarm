import { Rng, createRng } from '../../core/rng';
import { candidates, countSolutions, stepsToSolve } from './solver';
import { Cell, Grid, Puzzle, SudokuConfig, cloneGrid, emptyGrid } from './types';

/** Random complete Latin square of order n (randomised backtracking: every square is reachable). */
export function randomSolution(n: number, rng: Rng): number[][] {
  const g = emptyGrid(n);
  const rec = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n);
    const c = i % n;
    for (const s of rng.shuffle(candidates(g, r, c))) {
      g[r][c] = s;
      if (rec(i + 1)) return true;
    }
    g[r][c] = null;
    return false;
  };
  rec(0);
  return g as number[][];
}

function allCells(n: number): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out.push({ r, c });
  return out;
}

function inRange(v: number, range?: [number, number]) {
  return !range || (v >= range[0] && v <= range[1]);
}

export function puzzleKey(givens: Grid, targets: Cell[]): string {
  const g = givens.map((row) => row.map((v) => (v == null ? '.' : String(v))).join('')).join('/');
  return `${g}|${targets.map((t) => `${t.r}${t.c}`).join(',')}`;
}

/**
 * fill_all: remove cells one at a time (random order) while the puzzle keeps a
 * unique solution that a child can reach by plain row/column logic.
 */
function tryFillAll(cfg: SudokuConfig, rng: Rng): Puzzle | null {
  const n = cfg.size;
  const [minB, maxB] = cfg.blanks ?? [1, 1];
  const want = minB + rng.int(maxB - minB + 1);
  const solution = randomSolution(n, rng);
  const givens: Grid = cloneGrid(solution);
  const targets: Cell[] = [];
  for (const cell of rng.shuffle(allCells(n))) {
    if (targets.length >= want) break;
    givens[cell.r][cell.c] = null;
    const next = [...targets, cell];
    if (countSolutions(givens, 2) === 1 && stepsToSolve(givens, next) < Infinity) targets.push(cell);
    else givens[cell.r][cell.c] = solution[cell.r][cell.c];
  }
  if (targets.length !== want) return null;
  targets.sort((a, b) => a.r - b.r || a.c - b.c);
  const steps = stepsToSolve(givens, targets);
  if (!inRange(steps, cfg.steps)) return null;
  return { size: n, mode: 'fill_all', solution, givens, targets, steps, key: puzzleKey(givens, targets) };
}

/**
 * single_target (workbook style): choose one "?" cell, then hide other cells
 * (down to `givens` pictures) while the "?" can still be deduced. The rest of the board
 * does not need a unique completion – only the "?" must be forced.
 */
function trySingleTarget(cfg: SudokuConfig, rng: Rng): Puzzle | null {
  const n = cfg.size;
  const solution = randomSolution(n, rng);
  const target = rng.pick(allCells(n));
  const givens: Grid = cloneGrid(solution);
  givens[target.r][target.c] = null;
  const [minG, maxG] = cfg.givens ?? [0, 0];
  const want = minG + rng.int(maxG - minG + 1);
  const maxSteps = cfg.steps?.[1] ?? Infinity;
  let shown = n * n - 1;
  for (const cell of rng.shuffle(allCells(n).filter((c) => !(c.r === target.r && c.c === target.c)))) {
    if (shown <= want) break;
    givens[cell.r][cell.c] = null;
    if (stepsToSolve(givens, [target]) > maxSteps) givens[cell.r][cell.c] = solution[cell.r][cell.c];
    else shown--;
  }
  // with givens: [0, 0] we keep removing until nothing more can go (minimal clue set)
  if (cfg.givens && shown !== want) return null;
  const steps = stepsToSolve(givens, [target]);
  if (!inRange(steps, cfg.steps)) return null;
  const targets = [target];
  return { size: n, mode: 'single_target', solution, givens, targets, steps, key: puzzleKey(givens, targets) };
}

export interface GenerateOptions {
  rng?: Rng;
  /** Keys of recent puzzles to avoid repeating. */
  avoid?: ReadonlySet<string>;
  maxTries?: number;
}

export function generatePuzzle(cfg: SudokuConfig, opts: GenerateOptions = {}): Puzzle {
  const rng = opts.rng ?? createRng();
  const maxTries = opts.maxTries ?? 500;
  let fallback: Puzzle | null = null;
  for (let i = 0; i < maxTries; i++) {
    const p = cfg.mode === 'fill_all' ? tryFillAll(cfg, rng) : trySingleTarget(cfg, rng);
    if (!p) continue;
    if (!opts.avoid?.has(p.key)) return p;
    fallback ??= p;
  }
  if (fallback) return fallback; // every structure was recent (tiny boards): repeat is OK
  throw new Error(`Could not generate a puzzle for ${JSON.stringify(cfg)}`);
}
