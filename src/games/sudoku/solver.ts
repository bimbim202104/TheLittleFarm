import { Cell, Grid, cloneGrid } from './types';

/** Symbols that can still go in (r, c) without repeating in its row/column. */
export function candidates(grid: Grid, r: number, c: number): number[] {
  const n = grid.length;
  const used = new Set<number>();
  for (let i = 0; i < n; i++) {
    const a = grid[r][i];
    const b = grid[i][c];
    if (a != null) used.add(a);
    if (b != null) used.add(b);
  }
  const out: number[] = [];
  for (let s = 0; s < n; s++) if (!used.has(s)) out.push(s);
  return out;
}

/** True when no symbol repeats in any row or column (empty cells ignored). */
export function isConsistent(grid: Grid): boolean {
  const n = grid.length;
  for (let i = 0; i < n; i++) {
    const row = new Set<number>();
    const col = new Set<number>();
    for (let j = 0; j < n; j++) {
      const a = grid[i][j];
      const b = grid[j][i];
      if (a != null) {
        if (row.has(a)) return false;
        row.add(a);
      }
      if (b != null) {
        if (col.has(b)) return false;
        col.add(b);
      }
    }
  }
  return true;
}

/** Calls `visit` for each completion of `grid` until it returns false or `limit` is hit. */
export function forEachSolution(grid: Grid, visit: (g: number[][]) => boolean | void, limit = Infinity): number {
  const g = cloneGrid(grid);
  const n = g.length;
  let count = 0;
  let stop = false;
  const rec = (): void => {
    if (stop) return;
    // pick the empty cell with fewest candidates (fast for small grids)
    let best: { r: number; c: number; cand: number[] } | null = null;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (g[r][c] == null) {
          const cand = candidates(g, r, c);
          if (!best || cand.length < best.cand.length) best = { r, c, cand };
        }
    if (!best) {
      count++;
      if (visit(g as number[][]) === false || count >= limit) stop = true;
      return;
    }
    if (best.cand.length === 0) return;
    for (const s of best.cand) {
      g[best.r][best.c] = s;
      rec();
      g[best.r][best.c] = null;
      if (stop) return;
    }
  };
  if (isConsistent(g)) rec();
  return count;
}

export function countSolutions(grid: Grid, limit = 2): number {
  return forEachSolution(grid, () => {}, limit);
}

export interface PropagationResult {
  grid: Grid;
  /** wave[r][c] = wave in which the cell was deduced (0 = given, Infinity = never). */
  wave: number[][];
  waves: number;
}

/**
 * Human-style solving in "waves". In each wave every cell that can be deduced
 * from the board *at the start of the wave* is filled, using the two moves a
 * child can do by looking:
 *   - only one picture fits this cell (its row + column already hold the others)
 *   - this picture fits in only one cell of a row / column
 * The wave count is our difficulty measure.
 */
export function propagate(start: Grid): PropagationResult {
  const n = start.length;
  const grid = cloneGrid(start);
  const wave = grid.map((row) => row.map((v) => (v == null ? Infinity : 0)));
  let w = 0;
  for (;;) {
    const found: { r: number; c: number; s: number }[] = [];
    const add = (r: number, c: number, s: number) => {
      if (!found.some((f) => f.r === r && f.c === c)) found.push({ r, c, s });
    };
    // naked singles
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (grid[r][c] == null) {
          const cand = candidates(grid, r, c);
          if (cand.length === 1) add(r, c, cand[0]);
        }
    // hidden singles in rows and columns
    for (let i = 0; i < n; i++)
      for (let s = 0; s < n; s++) {
        if (!grid[i].includes(s)) {
          const spots = [];
          for (let c = 0; c < n; c++) if (grid[i][c] == null && candidates(grid, i, c).includes(s)) spots.push(c);
          if (spots.length === 1) add(i, spots[0], s);
        }
        if (!grid.some((row) => row[i] === s)) {
          const spots = [];
          for (let r = 0; r < n; r++) if (grid[r][i] == null && candidates(grid, r, i).includes(s)) spots.push(r);
          if (spots.length === 1) add(spots[0], i, s);
        }
      }
    if (found.length === 0) break;
    w++;
    for (const f of found) {
      grid[f.r][f.c] = f.s;
      wave[f.r][f.c] = w;
    }
  }
  return { grid, wave, waves: w };
}

/** Waves needed until every cell in `targets` is known (Infinity if logic alone can't). */
export function stepsToSolve(givens: Grid, targets: Cell[]): number {
  const { wave } = propagate(givens);
  return Math.max(...targets.map((t) => wave[t.r][t.c]));
}
