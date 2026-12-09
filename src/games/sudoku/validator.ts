import { Cell, Grid, Line, Puzzle } from './types';

export interface ValidationResult {
  /** every target cell has a picture */
  complete: boolean;
  correct: boolean;
  wrongCells: Cell[];
  /**
   * Rows / columns to highlight as a hint: where a wrong picture visibly
   * repeats. When the mistake is not visible (possible in single_target,
   * where some cells are blank) we point at the wrong cell's row and column.
   */
  hintLines: Line[];
}

/** `entries` holds the player's pictures for target cells (other cells are ignored). */
export function validate(puzzle: Puzzle, entries: Grid): ValidationResult {
  const n = puzzle.size;
  const board = puzzle.givens.map((row, r) => row.map((v, c) => v ?? entries[r][c]));
  const complete = puzzle.targets.every((t) => entries[t.r][t.c] != null);
  const wrongCells = puzzle.targets.filter((t) => entries[t.r][t.c] !== puzzle.solution[t.r][t.c]);
  const lines: Line[] = [];
  const addLine = (l: Line) => {
    if (!lines.some((x) => x.kind === l.kind && x.index === l.index)) lines.push(l);
  };
  for (const w of wrongCells) {
    const v = entries[w.r][w.c];
    if (v == null) continue;
    let visible = false;
    for (let i = 0; i < n; i++) {
      if (i !== w.c && board[w.r][i] === v) {
        addLine({ kind: 'row', index: w.r });
        visible = true;
      }
      if (i !== w.r && board[i][w.c] === v) {
        addLine({ kind: 'col', index: w.c });
        visible = true;
      }
    }
    if (!visible) {
      addLine({ kind: 'row', index: w.r });
      addLine({ kind: 'col', index: w.c });
    }
  }
  return { complete, correct: complete && wrongCells.length === 0, wrongCells, hintLines: lines };
}
