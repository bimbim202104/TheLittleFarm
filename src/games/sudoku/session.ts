import { validate, ValidationResult } from './validator';
import { Cell, Grid, Puzzle, emptyGrid } from './types';
import { Attempts, Feedback } from '../shared/attempts';

export type { Feedback };
/** For Sudoku, 'highlight' marks the rows / columns to look at again. */
export type SessionStatus = 'playing' | 'solved' | 'failed';

export interface CheckOutcome {
  feedback: Feedback;
  attempt: number;
  attemptsLeft: number;
  result: ValidationResult;
}

export class SudokuSession {
  readonly entries: Grid;
  status: SessionStatus = 'playing';
  private attempts: Attempts;

  constructor(readonly puzzle: Puzzle, readonly maxAttempts = 3) {
    this.entries = emptyGrid(puzzle.size);
    this.attempts = new Attempts(maxAttempts);
  }

  get wrongAttempts(): number {
    return this.attempts.wrong;
  }

  isTarget(cell: Cell): boolean {
    return this.puzzle.targets.some((t) => t.r === cell.r && t.c === cell.c);
  }

  /** Place (or clear with null) a picture. No checking happens here. */
  place(cell: Cell, symbol: number | null): boolean {
    if (this.status !== 'playing' || !this.isTarget(cell)) return false;
    this.entries[cell.r][cell.c] = symbol;
    return true;
  }

  get(cell: Cell): number | null {
    return this.entries[cell.r][cell.c];
  }

  /** Check is only allowed once every target cell is filled. */
  canCheck(): boolean {
    return this.status === 'playing' && this.puzzle.targets.every((t) => this.entries[t.r][t.c] != null);
  }

  check(): CheckOutcome {
    if (!this.canCheck()) throw new Error('check() called before all target cells are filled');
    const result = validate(this.puzzle, this.entries);
    const feedback = this.attempts.register(result.correct);
    if (feedback === 'solved') this.status = 'solved';
    if (feedback === 'failed') this.status = 'failed';
    return { feedback, attempt: this.attempts.wrong + (feedback === 'solved' ? 1 : 0), attemptsLeft: this.attempts.left, result };
  }

  /** Symbols placed in target cells (used as the reward: they "fly into the basket"). */
  answerSymbols(): number[] {
    return this.puzzle.targets.map((t) => this.entries[t.r][t.c]!).filter((v) => v != null);
  }
}
