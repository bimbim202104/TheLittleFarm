/**
 * Pure data types for Picture Sudoku (actually a Latin square: every symbol
 * appears once per row and once per column; there are no boxes).
 *
 * Symbols are plain indices 0..size-1. Which picture an index shows is decided
 * outside the engine (see data/symbolSets.ts), so artwork never leaks into logic.
 */
export interface Cell {
  r: number;
  c: number;
}

/** null = empty cell */
export type Grid = (number | null)[][];

/**
 * fill_all      – the player fills every empty cell, then presses Check.
 * single_target – like the workbook: some cells stay empty and are NOT asked;
 *                 only one "?" cell must be filled. The "?" is fully
 *                 determined by the visible pictures.
 */
export type SudokuMode = 'fill_all' | 'single_target';

export interface SudokuConfig {
  /** rows = columns = number of different pictures */
  size: number;
  mode: SudokuMode;
  /** fill_all: how many cells the player must fill, [min, max] */
  blanks?: [number, number];
  /**
   * Difficulty as "deduction waves" needed before the hardest target cell is
   * known. 1 = can be read directly from its row/column. [min, max]
   */
  steps?: [number, number];
  /** single_target: how many pictures are shown on the board, [min, max] */
  givens?: [number, number];
}

export interface Puzzle {
  size: number;
  mode: SudokuMode;
  /** Complete valid grid. */
  solution: number[][];
  /** What is shown on the board at start (null = empty). */
  givens: Grid;
  /** Cells the player must fill. Always a subset of the empty givens. */
  targets: Cell[];
  /** Deduction waves needed (see SudokuConfig.steps). */
  steps: number;
  /** Structural fingerprint, used to avoid repeating puzzles. */
  key: string;
}

export interface Line {
  kind: 'row' | 'col';
  index: number;
}

export const sameCell = (a: Cell, b: Cell) => a.r === b.r && a.c === b.c;

export function emptyGrid(size: number): Grid {
  return Array.from({ length: size }, () => Array<number | null>(size).fill(null));
}

export function cloneGrid<T extends number | null>(g: T[][]): T[][] {
  return g.map((row) => row.slice());
}
